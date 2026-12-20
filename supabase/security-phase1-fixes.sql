-- HexBridge Security Phase 1 fixes — PREVIEW / DO NOT APPLY LIVE WITHOUT
-- PREM'S EXPLICIT APPROVAL. Prepared 20 Dec 2026.
--
-- Before applying (Prem sitting):
-- 1. Confirm Prem's Auth user app_metadata.role = 'admin' (single admin
--    source of truth after this migration) and refresh his session.
-- 2. Check duplicate bids, which would block the unique index:
--      select project_id, designer_id, count(*) from public.bids
--      group by 1,2 having count(*) > 1;
-- 3. Confirm live columns/tables match phase2 + phase3 scripts.
-- 4. Apply in Supabase SQL editor as one transaction, then run the
--    verification queries at the bottom with test accounts.
-- Verified live 20 Dec 2026: admin role present, no duplicate bids,
-- tables present, floor-plans bucket absent (created below, private),
-- admin_settings UNRESTRICTED (secured below), Free Plan = no backups.
-- No-backup risk: transaction rolls back on error, but a successful
-- run cannot be point-in-time restored; export tables first or Prem
-- must explicitly accept. Safe to run once; re-runnable by design.
-- Rollback: policies/functions can be replaced from prior scripts; the
-- bucket can be made public again only by explicit decision (not advised).

begin;

-- Preflight: fail closed (whole transaction rolls back) if live schema
-- or data does not match what this migration expects.
do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.projects') is null
     or to_regclass('public.bids') is null
     or to_regclass('public.messages') is null
     or to_regclass('public.payment_orders') is null
     or to_regclass('public.credit_transactions') is null then
    raise exception 'HexBridge security migration: required table missing.';
  end if;
  if exists (
    select 1 from public.bids group by project_id, designer_id
    having count(*) > 1
  ) then
    raise exception 'HexBridge security migration: duplicate bids exist.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. Admin identity: trusted app_metadata only.
-- ---------------------------------------------------------------------
create or replace function public.is_hexbridge_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select coalesce((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false) $$;
revoke all on function public.is_hexbridge_admin() from public, anon;
grant execute on function public.is_hexbridge_admin() to authenticated, service_role;

create or replace function public.is_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select public.is_hexbridge_admin() $$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. Profiles RLS + privileged-field trigger.
--    SECURITY INVOKER is essential: direct client updates run as
--    authenticated/anon and are restricted; approved SECURITY DEFINER
--    RPCs and service-role jobs run as owner/service_role and may update
--    privileged fields through their own checks.
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "Users can view their own profile" on public.profiles;
drop policy if exists "Users can insert their own profile" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;
drop policy if exists "Users can delete their own profile" on public.profiles;
drop policy if exists "Admins can view all profiles" on public.profiles;
drop policy if exists "Profiles: own or admin select" on public.profiles;
drop policy if exists "Profiles: own insert" on public.profiles;
drop policy if exists "Profiles: own update" on public.profiles;
drop policy if exists "Profiles: admin update" on public.profiles;

create policy "Profiles: own or admin select" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_hexbridge_admin());
create policy "Profiles: own insert" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()) and role in ('homeowner', 'designer'));
create policy "Profiles: own update" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
create policy "Profiles: admin update" on public.profiles
  for update to authenticated
  using (public.is_hexbridge_admin())
  with check (public.is_hexbridge_admin());

create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin')
     or coalesce(auth.role(), '') = 'service_role' then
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

-- Homeowner display names for open projects, without exposing profiles.
create or replace function public.get_open_project_homeowners()
returns table (id uuid, full_name text)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  return query
  select distinct p.id, p.full_name
  from public.projects pr
  join public.profiles p on p.id = pr.homeowner_id
  where pr.status = 'open';
end;
$$;
revoke all on function public.get_open_project_homeowners() from public, anon;
grant execute on function public.get_open_project_homeowners() to authenticated;

-- Homeowner phone only after accepted bid (server endpoint also enforces).
create or replace function public.get_homeowner_contact_after_acceptance(p_project_id uuid)
returns table (full_name text, phone text)
language plpgsql security definer set search_path = ''
as $$
begin
  return query
  select p.full_name, p.phone
  from public.bids b
  join public.projects pr on pr.id = b.project_id
  join public.profiles p on p.id = pr.homeowner_id
  where b.project_id = p_project_id
    and b.designer_id = auth.uid()
    and b.status = 'accepted';
  if not found then
    raise exception 'Contact unlocks after the homeowner accepts your bid.';
  end if;
end;
$$;
revoke all on function public.get_homeowner_contact_after_acceptance(uuid) from public, anon;
grant execute on function public.get_homeowner_contact_after_acceptance(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Private floor-plans bucket: size/MIME limits (no SVG), scoped RLS.
--    App uploads server-side and serves 5-minute signed URLs. Direct
--    storage access is defence-in-depth, scoped the same way.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'floor-plans', 'floor-plans', false, 10485760,
  array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

do $$
declare pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (coalesce(qual, '') ilike '%floor-plans%'
           or coalesce(with_check, '') ilike '%floor-plans%')
  loop
    execute format('drop policy if exists %I on storage.objects', pol.policyname);
  end loop;
end $$;

create policy "Floor plans: owner upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'floor-plans'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and role = 'homeowner'
    )
  );

create policy "Floor plans: scoped select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'floor-plans'
    and (
      (storage.foldername(name))[1] = (select auth.uid()::text)
      or public.is_hexbridge_admin()
      or exists (
        select 1
        from public.projects pr
        join public.profiles me on me.id = (select auth.uid())
        where me.role = 'designer'
          and (
            pr.floor_plan_url = storage.objects.name
            or pr.floor_plan_url like '%/floor-plans/' || storage.objects.name
          )
          and (
            (pr.status = 'open' and me.verification_status = 'verified')
            or exists (
              select 1 from public.bids b
              where b.project_id = pr.id
                and b.designer_id = me.id
                and b.status = 'accepted'
            )
          )
      )
    )
  );

create policy "Floor plans: owner delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'floor-plans'
    and ((storage.foldername(name))[1] = (select auth.uid()::text)
         or public.is_hexbridge_admin())
  );

-- ---------------------------------------------------------------------
-- 4. Projects: server-derived tier + mandatory own floor-plan path.
-- ---------------------------------------------------------------------
alter table public.projects
  add column if not exists scope_type text
    check (scope_type in ('single_item', 'one_room', 'full_home', 'commercial')),
  add column if not exists finish_level text
    check (finish_level in ('standard', 'premium', 'luxury')),
  add column if not exists suggested_tier text,
  add column if not exists floor_plan_url text;

create or replace function public.derive_project_tier(p_scope text, p_finish text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when p_scope = 'single_item' and p_finish in ('premium', 'luxury') then 'premium'
    when p_scope in ('one_room', 'full_home', 'commercial') and p_finish = 'luxury' then 'luxury'
    when p_scope in ('one_room', 'full_home', 'commercial') and p_finish = 'premium' then 'premium'
    else 'essentials'
  end
$$;

create or replace function public.protect_project_insert()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin')
     or coalesce(auth.role(), '') = 'service_role'
     or public.is_hexbridge_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.homeowner_id is distinct from auth.uid() then
      raise exception 'Projects can only be posted for your own account.';
    end if;
    if new.scope_type is null or new.finish_level is null then
      raise exception 'Scope and finish level are required.';
    end if;
    if new.floor_plan_url is null
       or new.floor_plan_url like 'http://%'
       or new.floor_plan_url like 'https://%'
       or split_part(new.floor_plan_url, '/', 1) <> new.homeowner_id::text
       or lower(new.floor_plan_url) !~ '\.(pdf|png|jpg|jpeg|webp)$' then
      raise exception 'A floor plan uploaded to your HexBridge account is required.';
    end if;
    new.project_tier := public.derive_project_tier(new.scope_type, new.finish_level);
    new.suggested_tier := new.project_tier;
    new.status := 'open';
    return new;
  end if;

  -- Homeowner updates: status transitions only, no brief/tier/floor-plan
  -- edits through direct API. Admin/service bypass above.
  if old.homeowner_id = auth.uid() then
    if new.homeowner_id is distinct from old.homeowner_id
       or new.title is distinct from old.title
       or new.description is distinct from old.description
       or new.project_type is distinct from old.project_type
       or new.scope_type is distinct from old.scope_type
       or new.finish_level is distinct from old.finish_level
       or new.project_tier is distinct from old.project_tier
       or new.floor_plan_url is distinct from old.floor_plan_url then
      raise exception 'Project details can only be changed by an administrator.';
    end if;
    if new.status is distinct from old.status
       and not (
         (old.status = 'open' and new.status in ('assigned', 'cancelled'))
         or (old.status = 'assigned' and new.status in ('completed', 'cancelled'))
       ) then
      raise exception 'Invalid project status change.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_project_insert on public.projects;
create trigger protect_project_insert
before insert or update on public.projects
for each row execute function public.protect_project_insert();

alter table public.projects enable row level security;
drop policy if exists "Designers can view open projects" on public.projects;
drop policy if exists "Homeowners can view their projects" on public.projects;
drop policy if exists "Admins can view all projects" on public.projects;
drop policy if exists "Homeowners can create projects" on public.projects;
drop policy if exists "Admins can update projects" on public.projects;
drop policy if exists "Admins can delete projects" on public.projects;
drop policy if exists "Projects: scoped select" on public.projects;
drop policy if exists "Projects: homeowner insert" on public.projects;
drop policy if exists "Projects: homeowner or admin update" on public.projects;
drop policy if exists "Projects: admin delete" on public.projects;

create policy "Projects: scoped select" on public.projects
  for select to authenticated
  using (
    homeowner_id = (select auth.uid())
    or public.is_hexbridge_admin()
    or (
      status = 'open'
      and exists (
        select 1 from public.profiles
        where id = (select auth.uid()) and role = 'designer'
      )
    )
    or exists (
      select 1 from public.bids b
      where b.project_id = projects.id
        and b.designer_id = (select auth.uid())
        and b.status = 'accepted'
    )
  );
create policy "Projects: homeowner insert" on public.projects
  for insert to authenticated
  with check (
    homeowner_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and role = 'homeowner'
    )
  );
create policy "Projects: homeowner or admin update" on public.projects
  for update to authenticated
  using (homeowner_id = (select auth.uid()) or public.is_hexbridge_admin())
  with check (homeowner_id = (select auth.uid()) or public.is_hexbridge_admin());
create policy "Projects: admin delete" on public.projects
  for delete to authenticated
  using (public.is_hexbridge_admin());

-- ---------------------------------------------------------------------
-- 5. Bids: unique duplicate guard, eligibility RPC, scoped RLS.
-- ---------------------------------------------------------------------
alter table public.bids add column if not exists credits_spent integer;
create unique index if not exists bids_project_designer_unique
  on public.bids (project_id, designer_id);

create or replace function public.place_bid_with_credits(
  p_project_id uuid,
  p_bid_amount integer,
  p_timeline_days integer,
  p_message text,
  p_credit_cost integer
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
  v_designer public.profiles%rowtype;
  v_cost integer;
  v_bid_id uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if p_bid_amount is null or p_bid_amount <= 0 or p_bid_amount > 100000000 then
    raise exception 'Enter a valid bid amount.';
  end if;
  if p_timeline_days is null or p_timeline_days < 1 or p_timeline_days > 365 then
    raise exception 'Enter a timeline between 1 and 365 days.';
  end if;
  if length(coalesce(p_message, '')) > 2000 then
    raise exception 'Bid message is too long.';
  end if;

  select * into v_designer from public.profiles
  where id = auth.uid() for update;
  if not found or v_designer.role <> 'designer' then
    raise exception 'Only designers can place bids.';
  end if;
  if v_designer.verification_status <> 'verified' then
    raise exception 'Complete designer verification before bidding.';
  end if;

  select * into v_project from public.projects
  where id = p_project_id for update;
  if not found then raise exception 'Project not found.'; end if;
  if v_project.status <> 'open' then
    raise exception 'This project is no longer open for bids.';
  end if;
  if v_project.homeowner_id = auth.uid() then
    raise exception 'You cannot bid on your own project.';
  end if;

  v_cost := case lower(coalesce(v_project.project_tier, 'essentials'))
    when 'premium' then 2
    when 'luxury' then 5
    else 1
  end;
  if p_credit_cost is distinct from v_cost then
    raise exception 'Credit cost mismatch for this project tier.';
  end if;
  if exists (
    select 1 from public.bids
    where project_id = p_project_id and designer_id = auth.uid()
  ) then
    raise exception 'You have already placed a bid on this project.';
  end if;
  if coalesce(v_designer.bid_credits, 0) < v_cost then
    raise exception 'Insufficient bid credits.';
  end if;

  update public.profiles
  set bid_credits = bid_credits - v_cost, updated_at = now()
  where id = auth.uid();

  insert into public.bids (
    project_id, designer_id, bid_amount, timeline_days, message,
    status, razorpay_payment_id, credits_spent
  ) values (
    p_project_id, auth.uid(), p_bid_amount, p_timeline_days,
    nullif(trim(coalesce(p_message, '')), ''), 'pending',
    'bid_credit_' || extract(epoch from now())::bigint, v_cost
  ) returning id into v_bid_id;

  insert into public.credit_transactions (designer_id, delta, reason, reference)
  values (auth.uid(), -v_cost, 'bid_spend', 'bid:' || v_bid_id::text)
  on conflict (reference) do nothing;

  return v_bid_id;
exception
  when unique_violation then
    raise exception 'You have already placed a bid on this project.';
end;
$$;
revoke all on function public.place_bid_with_credits(uuid, integer, integer, text, integer)
  from public, anon;
grant execute on function public.place_bid_with_credits(uuid, integer, integer, text, integer)
  to authenticated;

create or replace function public.protect_bid_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin')
     or coalesce(auth.role(), '') = 'service_role'
     or public.is_hexbridge_admin() then
    return new;
  end if;
  -- Homeowner may only accept/reject a pending bid; nothing else changes.
  if old.status <> 'pending' or new.status not in ('accepted', 'rejected')
     or new.project_id is distinct from old.project_id
     or new.designer_id is distinct from old.designer_id
     or new.bid_amount is distinct from old.bid_amount
     or new.timeline_days is distinct from old.timeline_days
     or new.message is distinct from old.message
     or new.credits_spent is distinct from old.credits_spent then
    raise exception 'Bids can only be accepted or rejected by the project homeowner.';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_bid_update on public.bids;
create trigger protect_bid_update
before update on public.bids
for each row execute function public.protect_bid_update();

alter table public.bids enable row level security;
drop policy if exists "Admins can view all bids" on public.bids;
drop policy if exists "Bids: scoped select" on public.bids;
drop policy if exists "Bids: homeowner decision update" on public.bids;
-- No direct insert policy: bids are created only by place_bid_with_credits.
create policy "Bids: scoped select" on public.bids
  for select to authenticated
  using (
    designer_id = (select auth.uid())
    or public.is_hexbridge_admin()
    or exists (
      select 1 from public.projects pr
      where pr.id = bids.project_id
        and pr.homeowner_id = (select auth.uid())
    )
  );
create policy "Bids: homeowner decision update" on public.bids
  for update to authenticated
  using (
    public.is_hexbridge_admin()
    or exists (
      select 1 from public.projects pr
      where pr.id = bids.project_id
        and pr.homeowner_id = (select auth.uid())
    )
  )
  with check (
    public.is_hexbridge_admin()
    or exists (
      select 1 from public.projects pr
      where pr.id = bids.project_id
        and pr.homeowner_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------
-- 6. Messages: accepted-bid rule in RLS + read-only update guard.
-- ---------------------------------------------------------------------
alter table public.messages enable row level security;
drop policy if exists "Users can read their project messages" on public.messages;
drop policy if exists "Users can send their project messages" on public.messages;
drop policy if exists "Receivers can mark messages as read" on public.messages;
drop policy if exists "Messages: participant select" on public.messages;
drop policy if exists "Messages: accepted-bid insert" on public.messages;
drop policy if exists "Messages: receiver read update" on public.messages;

create policy "Messages: participant select" on public.messages
  for select to authenticated
  using (
    sender_id = (select auth.uid())
    or receiver_id = (select auth.uid())
    or public.is_hexbridge_admin()
  );
create policy "Messages: accepted-bid insert" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and length(trim(message)) between 1 and 2000
    and exists (
      select 1
      from public.bids b
      join public.projects pr on pr.id = b.project_id
      where b.project_id = messages.project_id
        and b.status = 'accepted'
        and (
          (b.designer_id = messages.sender_id and pr.homeowner_id = messages.receiver_id)
          or (pr.homeowner_id = messages.sender_id and b.designer_id = messages.receiver_id)
        )
    )
  );
create policy "Messages: receiver read update" on public.messages
  for update to authenticated
  using (receiver_id = (select auth.uid()))
  with check (receiver_id = (select auth.uid()));

create or replace function public.protect_message_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin')
     or coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if new.project_id is distinct from old.project_id
     or new.sender_id is distinct from old.sender_id
     or new.receiver_id is distinct from old.receiver_id
     or new.message is distinct from old.message
     or new.created_at is distinct from old.created_at then
    raise exception 'Messages cannot be edited.';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_message_update on public.messages;
create trigger protect_message_update
before update on public.messages
for each row execute function public.protect_message_update();

-- ---------------------------------------------------------------------
-- 7. Admin RPCs use app_metadata; legacy credit-mint RPCs revoked.
-- ---------------------------------------------------------------------
create or replace function public.review_designer_verification(
  p_designer_id uuid, p_decision text, p_note text default null
)
returns table (verification_status text, bid_credits integer)
language plpgsql security definer set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_balance integer;
begin
  if not public.is_hexbridge_admin() then
    raise exception 'Only admins can review designers.';
  end if;
  if p_decision not in ('verified', 'rejected') then
    raise exception 'Decision must be verified or rejected.';
  end if;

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
        free_credits_granted_at = now(), updated_at = now()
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
revoke all on function public.review_designer_verification(uuid, text, text) from public, anon;
grant execute on function public.review_designer_verification(uuid, text, text) to authenticated;

create or replace function public.admin_list_users()
returns setof public.profiles
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_hexbridge_admin() then
    raise exception 'Only admins can view users.';
  end if;
  return query select * from public.profiles order by created_at desc;
end;
$$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;

create or replace function public.refund_tier_difference(
  p_project_id uuid, p_old_tier text, p_new_tier text
)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_old_cost integer;
  v_new_cost integer;
  v_refunded integer := 0;
  v_bid record;
begin
  if not public.is_hexbridge_admin() then
    raise exception 'Only admins can refund tier differences.';
  end if;
  v_old_cost := case lower(coalesce(p_old_tier, 'essentials'))
    when 'premium' then 2 when 'luxury' then 5 else 1 end;
  v_new_cost := case lower(coalesce(p_new_tier, 'essentials'))
    when 'premium' then 2 when 'luxury' then 5 else 1 end;
  if v_old_cost <= v_new_cost then return 0; end if;

  for v_bid in
    select id, designer_id, coalesce(credits_spent, v_old_cost) as spent
    from public.bids where project_id = p_project_id
  loop
    if v_bid.spent > v_new_cost then
      insert into public.credit_transactions (designer_id, delta, reason, reference)
      values (
        v_bid.designer_id, v_bid.spent - v_new_cost, 'refund',
        'tier_correction:' || p_project_id::text || ':' || v_bid.id::text
      ) on conflict (reference) do nothing;
      if found then
        update public.profiles
        set bid_credits = coalesce(bid_credits, 0) + (v_bid.spent - v_new_cost),
            updated_at = now()
        where id = v_bid.designer_id;
        v_refunded := v_refunded + 1;
      end if;
    end if;
  end loop;

  update public.tier_reports
  set status = 'corrected', resolved_at = now()
  where project_id = p_project_id and status = 'open';
  return v_refunded;
end;
$$;
revoke all on function public.refund_tier_difference(uuid, text, text) from public, anon;
grant execute on function public.refund_tier_difference(uuid, text, text) to authenticated;

-- Legacy mint/consume/refund RPCs must never be client-callable.
do $$
begin
  if to_regprocedure('public.add_bid_credits(integer)') is not null then
    revoke all on function public.add_bid_credits(integer) from public, anon, authenticated;
  end if;
  if to_regprocedure('public.refund_bid_credit()') is not null then
    revoke all on function public.refund_bid_credit() from public, anon, authenticated;
  end if;
  if to_regprocedure('public.consume_bid_credit()') is not null then
    revoke all on function public.consume_bid_credit() from public, anon, authenticated;
  end if;
  if to_regprocedure('public.grant_paid_credits(uuid,integer,text,text,integer,text)') is not null then
    revoke all on function public.grant_paid_credits(uuid, integer, text, text, integer, text)
      from public, anon, authenticated;
    grant execute on function public.grant_paid_credits(uuid, integer, text, text, integer, text)
      to service_role;
  end if;
end $$;

-- Ledger/payment/tier-report read scope.
alter table public.credit_transactions enable row level security;
drop policy if exists "Designers can view their own credit transactions" on public.credit_transactions;
create policy "Designers can view their own credit transactions"
  on public.credit_transactions for select to authenticated
  using (designer_id = (select auth.uid()) or public.is_hexbridge_admin());

alter table public.payment_orders enable row level security;
drop policy if exists "Designers can view their own payment orders" on public.payment_orders;
create policy "Designers can view their own payment orders"
  on public.payment_orders for select to authenticated
  using (
    designer_id = (select auth.uid())
    or user_id = (select auth.uid())
    or public.is_hexbridge_admin()
  );

alter table public.tier_reports enable row level security;
drop policy if exists "Designers can report tier mismatch" on public.tier_reports;
drop policy if exists "Reporters can view their own tier reports" on public.tier_reports;
create policy "Designers can report tier mismatch"
  on public.tier_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid())
        and role = 'designer'
        and verification_status = 'verified'
    )
  );
create policy "Reporters can view their own tier reports"
  on public.tier_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_hexbridge_admin());

-- admin_settings was UNRESTRICTED live (20 Dec 2026) and is not read by
-- app code; lock to admin only (service_role bypasses RLS as before).
do $$
declare pol record;
begin
  if to_regclass('public.admin_settings') is not null then
    execute 'alter table public.admin_settings enable row level security';
    for pol in
      select policyname from pg_policies
      where schemaname = 'public' and tablename = 'admin_settings'
    loop
      execute format(
        'drop policy if exists %I on public.admin_settings', pol.policyname);
    end loop;
    execute 'create policy "Admin settings: admin only" '
      || 'on public.admin_settings for all to authenticated '
      || 'using (public.is_hexbridge_admin()) '
      || 'with check (public.is_hexbridge_admin())';
    execute 'revoke all on public.admin_settings from anon';
  end if;
end $$;

notify pgrst, 'reload schema';
commit;

-- Verification after applying (run separately, test accounts only):
-- select id, public, file_size_limit, allowed_mime_types
--   from storage.buckets where id = 'floor-plans';
-- select tablename, policyname, cmd from pg_policies
--   where schemaname in ('public','storage') order by 1,2;
-- select relname, relrowsecurity from pg_class
--   where relname in ('admin_settings','profiles','projects','bids');
-- As test designer: direct update profiles set bid_credits=999,
--   verification_status='verified', role='admin' where id=auth.uid();
--   -> values must remain unchanged.
-- As unverified designer: place_bid_with_credits -> must raise.
-- As designer without accepted bid: insert message -> must be denied.
-- As homeowner: insert project with luxury tier + external floor-plan URL
--   -> must be denied / tier derived from scope+finish.
