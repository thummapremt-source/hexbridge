-- HexBridge Phase 3: designer profiles + portfolio-review verification.
-- Additive only. No ID/GST document upload at launch.
begin;

alter table public.profiles
  add column if not exists bio text,
  add column if not exists experience_years integer check (experience_years is null or (experience_years >= 0 and experience_years <= 60)),
  add column if not exists service_areas text,
  add column if not exists specialisations text,
  add column if not exists portfolio_url text,
  add column if not exists instagram_url text,
  add column if not exists verification_requested_at timestamptz,
  add column if not exists verified_at timestamptz,
  add column if not exists verification_note text;

-- Protect privileged profile fields from direct client updates. Security-definer
-- RPCs below run as the function owner and can update verification/credits.
create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.role not in ('designer', 'homeowner') then
      raise exception 'Role must be designer or homeowner.';
    end if;
    new.bid_credits := 0;
    new.verification_status := 'unverified';
    new.profile_completed_at := null;
    new.free_credits_granted_at := null;
    new.founding_designer_until := null;
    new.verification_requested_at := null;
    new.verified_at := null;
    new.verification_note := null;
    return new;
  end if;

  new.role := old.role;
  new.bid_credits := old.bid_credits;
  new.verification_status := old.verification_status;
  new.profile_completed_at := old.profile_completed_at;
  new.free_credits_granted_at := old.free_credits_granted_at;
  new.founding_designer_until := old.founding_designer_until;
  new.verification_requested_at := old.verification_requested_at;
  new.verified_at := old.verified_at;
  new.verification_note := old.verification_note;
  return new;
end;
$$;

drop trigger if exists protect_profile_privileges on public.profiles;
create trigger protect_profile_privileges
before insert or update on public.profiles
for each row execute function public.protect_profile_privileges();

create or replace function public.submit_designer_verification(
  p_full_name text,
  p_phone text,
  p_company_name text,
  p_state text,
  p_city text,
  p_bio text,
  p_experience_years integer,
  p_service_areas text,
  p_specialisations text,
  p_portfolio_url text,
  p_instagram_url text
)
returns table (verification_status text, profile_completed_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_complete boolean;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if length(v_phone) = 12 and left(v_phone, 2) = '91' then v_phone := right(v_phone, 10); end if;
  if length(v_phone) <> 10 or left(v_phone, 1) not in ('6','7','8','9') then
    raise exception 'Enter a valid 10-digit Indian mobile number.';
  end if;
  if coalesce(trim(p_portfolio_url), '') = '' and coalesce(trim(p_instagram_url), '') = '' then
    raise exception 'Add a portfolio or Instagram link for review.';
  end if;
  if coalesce(trim(p_portfolio_url), '') <> '' and trim(p_portfolio_url) !~* '^https?://' then
    raise exception 'Portfolio link must start with http:// or https://';
  end if;
  if coalesce(trim(p_instagram_url), '') <> '' and trim(p_instagram_url) !~* '^https?://' then
    raise exception 'Instagram link must start with http:// or https://';
  end if;

  v_complete :=
    coalesce(trim(p_full_name), '') <> '' and
    coalesce(trim(p_state), '') <> '' and
    coalesce(trim(p_city), '') <> '' and
    length(coalesce(trim(p_bio), '')) >= 40 and
    p_experience_years is not null and
    coalesce(trim(p_service_areas), '') <> '' and
    coalesce(trim(p_specialisations), '') <> '';

  if not v_complete then
    raise exception 'Complete name, city, bio (40+ characters), experience, service areas and specialisations.';
  end if;

  return query
  update public.profiles p
  set full_name = trim(p_full_name),
      phone = v_phone,
      company_name = nullif(trim(p_company_name), ''),
      state = trim(p_state),
      city = trim(p_city),
      bio = trim(p_bio),
      experience_years = p_experience_years,
      service_areas = trim(p_service_areas),
      specialisations = trim(p_specialisations),
      portfolio_url = nullif(trim(p_portfolio_url), ''),
      instagram_url = nullif(trim(p_instagram_url), ''),
      profile_completed_at = coalesce(p.profile_completed_at, now()),
      verification_status = case when p.verification_status = 'verified' then 'verified' else 'pending' end,
      verification_requested_at = case when p.verification_status = 'verified' then p.verification_requested_at else now() end,
      verification_note = case when p.verification_status = 'verified' then p.verification_note else null end,
      updated_at = now()
  where p.id = auth.uid() and p.role = 'designer'
  returning p.verification_status, p.profile_completed_at;

  if not found then raise exception 'Only designers can submit verification.'; end if;
end;
$$;

revoke all on function public.submit_designer_verification(text,text,text,text,text,text,integer,text,text,text,text) from public, anon;
grant execute on function public.submit_designer_verification(text,text,text,text,text,text,integer,text,text,text,text) to authenticated;

create or replace function public.review_designer_verification(
  p_designer_id uuid,
  p_decision text,
  p_note text default null
)
returns table (verification_status text, bid_credits integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean;
  v_profile public.profiles%rowtype;
  v_balance integer;
begin
  select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin') into v_is_admin;
  if not v_is_admin then raise exception 'Only admins can review designers.'; end if;
  if p_decision not in ('verified', 'rejected') then raise exception 'Decision must be verified or rejected.'; end if;

  update public.profiles
  set verification_status = p_decision,
      verified_at = case when p_decision = 'verified' then now() else null end,
      verification_note = nullif(trim(p_note), ''),
      updated_at = now()
  where id = p_designer_id and role = 'designer'
  returning * into v_profile;

  if not found then raise exception 'Designer not found.'; end if;

  if p_decision = 'verified'
     and v_profile.profile_completed_at is not null
     and v_profile.free_credits_granted_at is null then
    update public.profiles
    set bid_credits = coalesce(profiles.bid_credits, 0) + 2,
        free_credits_granted_at = now(),
        updated_at = now()
    where id = p_designer_id
    returning profiles.bid_credits into v_balance;

    insert into public.credit_transactions (designer_id, delta, reason, reference)
    values (p_designer_id, 2, 'free_grant', 'free_grant:' || p_designer_id::text)
    on conflict (reference) do nothing;
  else
    v_balance := v_profile.bid_credits;
  end if;

  return query select p_decision, v_balance;
end;
$$;

revoke all on function public.review_designer_verification(uuid,text,text) from public, anon;
grant execute on function public.review_designer_verification(uuid,text,text) to authenticated;


create or replace function public.admin_list_users()
returns setof public.profiles
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists(select 1 from public.profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Only admins can view users.';
  end if;
  return query select * from public.profiles order by created_at desc;
end;
$$;

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

create or replace function public.get_bid_designer_profiles(p_project_id uuid)
returns table (
  id uuid,
  full_name text,
  phone text,
  company_name text,
  city text,
  state text,
  bio text,
  experience_years integer,
  service_areas text,
  specialisations text,
  portfolio_url text,
  instagram_url text,
  verification_status text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists(
    select 1 from public.projects
    where projects.id = p_project_id and projects.homeowner_id = auth.uid()
  ) then
    raise exception 'Only the project homeowner can view bidder profiles.';
  end if;

  return query
  select distinct
    p.id,
    p.full_name,
    case when b.status = 'accepted' then p.phone else null end,
    p.company_name,
    p.city,
    p.state,
    p.bio,
    p.experience_years,
    p.service_areas,
    p.specialisations,
    p.portfolio_url,
    p.instagram_url,
    p.verification_status
  from public.bids b
  join public.profiles p on p.id = b.designer_id
  where b.project_id = p_project_id;
end;
$$;

revoke all on function public.get_bid_designer_profiles(uuid) from public, anon;
grant execute on function public.get_bid_designer_profiles(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
