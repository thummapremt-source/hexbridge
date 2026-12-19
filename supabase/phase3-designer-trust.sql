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
    set bid_credits = coalesce(bid_credits, 0) + 2,
        free_credits_granted_at = now(),
        updated_at = now()
    where id = p_designer_id
    returning bid_credits into v_balance;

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

notify pgrst, 'reload schema';
commit;
