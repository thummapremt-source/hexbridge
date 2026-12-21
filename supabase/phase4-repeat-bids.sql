-- HexBridge Phase 4: repeat bids on the same project.
-- DRAFT — DO NOT APPLY LIVE WITHOUT PREM'S EXPLICIT APPROVAL.
-- Prepared 21 Dec 2026 for Prem's decision: a designer may bid any number
-- of times on the same project; every bid is a new row and costs the
-- project's tier credits (Essentials 1, Premium 2, Luxury 5). Credit
-- numbers and tier rules are NOT changed here.
--
-- What this changes:
--   1. Drops the unique index bids_project_designer_unique
--      (one bid per designer per project).
--   2. Adds bids.client_request_id + a unique index per designer, so a
--      double-click, retry or slow network can never create or charge the
--      same bid twice: the second call returns the first bid, no charge.
--   3. New place_bid_with_credits(..., p_client_request_id uuid) returning
--      jsonb {ok, bid_id, credits_spent, balance, replayed, bid_count}.
--      Same checks as before (signed in, verified designer, open project,
--      not own project, tier cost matches, enough credits), minus the
--      "already placed a bid" block. Credits, bid row and ledger entry are
--      written in one transaction; the designer row is locked first so
--      concurrent bids by the same designer serialise.
--   4. The old 5-argument place_bid_with_credits stays callable (the live
--      site uses it until the new code is deployed) but now delegates to
--      the new function, so it also allows repeat bids.
--   5. protect_bid_update also freezes client_request_id.
--   6. get_bid_designer_profiles returns ONE row per designer, with the
--      phone only if that designer has an accepted bid on the project.
--      (With repeat bids the old version could return two rows for one
--      designer and the homeowner page could show "Phone: Not available".)
--
-- Not changed: accept_bid (accepts one bid, rejects every other pending
-- bid, including the same designer's other bids), refund_tier_difference
-- (already per bid, ledger-capped), messages policies (accepted bid only),
-- pricing, credit packages, tiers.
--
-- Order: apply this BEFORE deploying the app change that calls the
-- 6-argument function. If the app deploys first, bidding fails closed
-- with "function not found" (no credits are taken).
--
-- Rollback (only if no project has two bids from the same designer yet):
--   drop function public.place_bid_with_credits(uuid,integer,integer,text,integer,uuid);
--   re-run section 5 "place_bid_with_credits" and section "protect_bid_update"
--     of supabase/security-phase1-fixes.sql, and
--     get_bid_designer_profiles from supabase/phase3-designer-trust.sql;
--   drop index public.bids_designer_request_unique;
--   alter table public.bids drop column client_request_id;
--   create unique index bids_project_designer_unique on public.bids (project_id, designer_id);
--   (the last line fails once repeat bids exist; that is expected).

begin;

-- Preflight: fail closed if the live schema is not what this expects.
do $$
begin
  if to_regprocedure('public.place_bid_with_credits(uuid,integer,integer,text,integer)') is null then
    raise exception 'Phase 4: place_bid_with_credits(uuid,integer,integer,text,integer) missing. Apply security-phase1-fixes.sql first.';
  end if;
  if to_regprocedure('public.accept_bid(uuid,uuid)') is null then
    raise exception 'Phase 4: accept_bid(uuid,uuid) missing. Apply security-phase1-fixes.sql first.';
  end if;
  if to_regclass('public.bids_one_accepted_per_project') is null then
    raise exception 'Phase 4: index bids_one_accepted_per_project missing.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'bids' and column_name = 'credits_spent'
  ) then
    raise exception 'Phase 4: bids.credits_spent missing.';
  end if;
  if not exists (
    select 1 from pg_index i
    where i.indrelid = 'public.credit_transactions'::regclass
      and i.indisunique and i.indnatts = 1 and i.indpred is null
      and (select a.attname from pg_attribute a
           where a.attrelid = i.indrelid and a.attnum = i.indkey[0]) = 'reference'
  ) then
    raise exception 'Phase 4: credit_transactions.reference has no unique index.';
  end if;
end $$;

-- 1. Allow repeat bids.
drop index if exists public.bids_project_designer_unique;

-- 2. Idempotency key per bid submission.
alter table public.bids add column if not exists client_request_id uuid;
create unique index if not exists bids_designer_request_unique
  on public.bids (designer_id, client_request_id)
  where client_request_id is not null;

-- 3. New bid function.
create or replace function public.place_bid_with_credits(
  p_project_id uuid,
  p_bid_amount integer,
  p_timeline_days integer,
  p_message text,
  p_credit_cost integer,
  p_client_request_id uuid
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_project public.projects%rowtype;
  v_designer public.profiles%rowtype;
  v_existing public.bids%rowtype;
  v_cost integer;
  v_bid_id uuid;
  v_balance integer;
  v_count integer;
begin
  if v_uid is null then raise exception 'Please sign in.'; end if;

  -- Lock the designer row first: every bid by this designer (and every
  -- replay of the same request) waits here, so balance checks and the
  -- replay lookup below always see the latest committed state.
  select * into v_designer from public.profiles
  where id = v_uid for update;
  if not found or v_designer.role <> 'designer' then
    raise exception 'Only designers can place bids.';
  end if;

  -- Replay of a submission that already succeeded: return it, no charge.
  if p_client_request_id is not null then
    select * into v_existing from public.bids
    where designer_id = v_uid and client_request_id = p_client_request_id;
    if found then
      if v_existing.project_id is distinct from p_project_id then
        raise exception 'This bid request was already used. Please reload the page.';
      end if;
      select count(*) into v_count from public.bids
      where project_id = p_project_id and designer_id = v_uid;
      return jsonb_build_object(
        'ok', true, 'replayed', true, 'bid_id', v_existing.id,
        'credits_spent', coalesce(v_existing.credits_spent, 0),
        'balance', coalesce(v_designer.bid_credits, 0),
        'bid_count', v_count);
    end if;
  end if;

  if p_bid_amount is null or p_bid_amount <= 0 or p_bid_amount > 100000000 then
    raise exception 'Enter a valid bid amount.';
  end if;
  if p_timeline_days is null or p_timeline_days < 1 or p_timeline_days > 365 then
    raise exception 'Enter a timeline between 1 and 365 days.';
  end if;
  if length(coalesce(p_message, '')) > 2000 then
    raise exception 'Bid message is too long.';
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
  if v_project.homeowner_id = v_uid then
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
  if coalesce(v_designer.bid_credits, 0) < v_cost then
    raise exception 'Insufficient bid credits.';
  end if;

  v_bid_id := gen_random_uuid();

  update public.profiles
  set bid_credits = bid_credits - v_cost, updated_at = now()
  where id = v_uid
  returning bid_credits into v_balance;

  insert into public.bids (
    id, project_id, designer_id, bid_amount, timeline_days, message,
    status, razorpay_payment_id, credits_spent, client_request_id
  ) values (
    v_bid_id, p_project_id, v_uid, p_bid_amount, p_timeline_days,
    nullif(trim(coalesce(p_message, '')), ''), 'pending',
    'bid_credit_' || v_bid_id::text, v_cost, p_client_request_id
  );

  -- Exactly one ledger entry per bid. No "on conflict do nothing": if it
  -- cannot be written, the whole bid (and the deduction) rolls back.
  insert into public.credit_transactions (designer_id, delta, reason, reference)
  values (v_uid, -v_cost, 'bid_spend', 'bid:' || v_bid_id::text);

  select count(*) into v_count from public.bids
  where project_id = p_project_id and designer_id = v_uid;

  return jsonb_build_object(
    'ok', true, 'replayed', false, 'bid_id', v_bid_id,
    'credits_spent', v_cost, 'balance', v_balance, 'bid_count', v_count);
end;
$$;
revoke all on function public.place_bid_with_credits(uuid, integer, integer, text, integer, uuid)
  from public, anon;
grant execute on function public.place_bid_with_credits(uuid, integer, integer, text, integer, uuid)
  to authenticated;

-- 4. Old signature: same name, arguments and return type as before, now
--    delegating (no idempotency key, so no replay protection).
create or replace function public.place_bid_with_credits(
  p_project_id uuid,
  p_bid_amount integer,
  p_timeline_days integer,
  p_message text,
  p_credit_cost integer
)
returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  return (public.place_bid_with_credits(
    p_project_id, p_bid_amount, p_timeline_days, p_message, p_credit_cost, null::uuid
  ) ->> 'bid_id')::uuid;
end;
$$;
revoke all on function public.place_bid_with_credits(uuid, integer, integer, text, integer)
  from public, anon;
grant execute on function public.place_bid_with_credits(uuid, integer, integer, text, integer)
  to authenticated;

-- 5. Bid update guard: as in security-phase1-fixes.sql, plus
--    client_request_id is frozen.
create or replace function public.protect_bid_update()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin')
     or coalesce(auth.role(), '') = 'service_role'
     or public.is_hexbridge_admin() then
    return new;
  end if;
  if new.status is not distinct from old.status
     and new.project_id is not distinct from old.project_id
     and new.designer_id is not distinct from old.designer_id
     and new.bid_amount is not distinct from old.bid_amount
     and new.timeline_days is not distinct from old.timeline_days
     and new.message is not distinct from old.message
     and new.credits_spent is not distinct from old.credits_spent
     and new.client_request_id is not distinct from old.client_request_id then
    return new;
  end if;
  if old.status <> 'pending' or new.status <> 'rejected'
     or new.project_id is distinct from old.project_id
     or new.designer_id is distinct from old.designer_id
     or new.bid_amount is distinct from old.bid_amount
     or new.timeline_days is distinct from old.timeline_days
     or new.message is distinct from old.message
     or new.credits_spent is distinct from old.credits_spent
     or new.client_request_id is distinct from old.client_request_id then
    raise exception 'Bids can only be rejected directly by the project homeowner; use accept_bid() to accept.';
  end if;
  return new;
end;
$$;

-- 6. One profile row per bidding designer; phone only after acceptance.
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
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.projects
    where projects.id = p_project_id and projects.homeowner_id = auth.uid()
  ) then
    raise exception 'Only the project homeowner can view bidder profiles.';
  end if;

  return query
  select
    p.id,
    p.full_name,
    case when bool_or(b.status = 'accepted') then p.phone else null end,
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
  where b.project_id = p_project_id
  group by p.id;
end;
$$;
revoke all on function public.get_bid_designer_profiles(uuid) from public, anon;
grant execute on function public.get_bid_designer_profiles(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;

-- Verification after applying (test accounts only):
-- select indexname from pg_indexes where tablename = 'bids';
--   -> bids_project_designer_unique absent; bids_designer_request_unique present.
-- As a verified designer with credits, twice on the same open project:
--   select public.place_bid_with_credits('<project>', 50000, 30, 'a', <cost>, gen_random_uuid());
--   -> two bids, two ledger rows 'bid:<id>', balance down by 2 x cost.
-- Same call repeated with the SAME request id -> "replayed": true, balance unchanged.
