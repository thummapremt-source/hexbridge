-- HexBridge Phase 2 pricing alignment — DO NOT APPLY without Prem's approval.
-- Prepared 19 Dec 2026. Status: UNAPPLIED.
--
-- Why: pricing copy/code now uses lib/pricing.js, but the database still has
-- legacy credit RPCs that any signed-in designer can call directly:
--   add_bid_credits(n)   -> mint free credits
--   refund_bid_credit()  -> mint 1 credit per call
-- Before charging real money, credit grants must be server-only and
-- idempotent, bid placement must deduct 1/2/5 credits atomically, and the
-- 2 free credits need verification + one-time grant tracking.
--
-- Rollback notes: dropping the new tables/functions and re-granting execute
-- on the legacy RPCs restores previous behaviour. Columns added to profiles
-- are nullable and can be left in place safely.

-- 1. Profile fields for founding pricing, verification and free credits.
alter table public.profiles
  add column if not exists founding_designer_until timestamptz,
  add column if not exists verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  add column if not exists profile_completed_at timestamptz,
  add column if not exists free_credits_granted_at timestamptz;

-- 2. Credit ledger: every grant/spend/refund with an idempotency reference.
create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  designer_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null,
  reason text not null check (reason in ('purchase', 'free_grant', 'bid_spend', 'refund', 'admin_adjustment')),
  reference text not null,
  package_id text,
  amount_paise integer,
  created_at timestamptz not null default now(),
  unique (reference)
);

alter table public.credit_transactions enable row level security;

create policy "Designers can view their own credit transactions"
on public.credit_transactions
for select
using (auth.uid() = designer_id);

-- 3. Payment orders (Razorpay), one row per payment id.
create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  designer_id uuid not null references public.profiles(id) on delete cascade,
  package_id text not null,
  credits integer not null,
  amount_paise integer not null,
  razorpay_order_id text,
  razorpay_payment_id text unique,
  status text not null default 'created' check (status in ('created', 'paid', 'failed', 'refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.payment_orders enable row level security;

create policy "Designers can view their own payment orders"
on public.payment_orders
for select
using (auth.uid() = designer_id);

-- 4. Server-only paid grant. Called by /api/razorpay (PUT) with the
-- service-role key after signature verification. Idempotent on payment id:
-- replaying the same payment returns the current balance without re-granting.
create or replace function public.grant_paid_credits(
  p_designer_id uuid,
  p_credits integer,
  p_payment_reference text,
  p_package_id text,
  p_amount_paise integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_credits integer;
begin
  if p_credits is null or p_credits <= 0 then
    raise exception 'Credits to grant must be greater than zero';
  end if;

  insert into public.credit_transactions (designer_id, delta, reason, reference, package_id, amount_paise)
  values (p_designer_id, p_credits, 'purchase', 'razorpay:' || p_payment_reference, p_package_id, p_amount_paise)
  on conflict (reference) do nothing;

  if not found then
    select bid_credits into updated_credits from public.profiles where id = p_designer_id;
    return updated_credits;
  end if;

  insert into public.payment_orders (designer_id, package_id, credits, amount_paise, razorpay_payment_id, status)
  values (p_designer_id, p_package_id, p_credits, p_amount_paise, p_payment_reference, 'paid')
  on conflict (razorpay_payment_id) do update set status = 'paid', updated_at = now();

  update public.profiles
  set bid_credits = coalesce(bid_credits, 0) + p_credits,
      updated_at = now()
  where id = p_designer_id and role = 'designer'
  returning bid_credits into updated_credits;

  if updated_credits is null then
    raise exception 'Only designers can receive bid credits';
  end if;

  return updated_credits;
end;
$$;

revoke all on function public.grant_paid_credits(uuid, integer, text, text, integer) from public, anon, authenticated;
grant execute on function public.grant_paid_credits(uuid, integer, text, text, integer) to service_role;

-- 5. One-time 2 free credits after profile completion + verification.
-- Verification itself is Phase 3 (nothing sets verification_status yet), so
-- this grants nothing until an admin/verification flow marks a designer
-- verified. Safe to call on every Buy Bids page load.
create or replace function public.grant_free_credits_if_eligible()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_credits integer;
begin
  update public.profiles
  set bid_credits = coalesce(bid_credits, 0) + 2,
      free_credits_granted_at = now(),
      updated_at = now()
  where id = auth.uid()
    and role = 'designer'
    and verification_status = 'verified'
    and profile_completed_at is not null
    and free_credits_granted_at is null
  returning bid_credits into updated_credits;

  if updated_credits is not null then
    insert into public.credit_transactions (designer_id, delta, reason, reference)
    values (auth.uid(), 2, 'free_grant', 'free_grant:' || auth.uid()::text)
    on conflict (reference) do nothing;
    return updated_credits;
  end if;

  select bid_credits into updated_credits from public.profiles where id = auth.uid();
  return updated_credits;
end;
$$;

grant execute on function public.grant_free_credits_if_eligible() to authenticated;

-- 6. Atomic bid placement: deduct tier credit cost (1/2/5, validated
-- server-side from the project's tier) and insert the bid in one
-- transaction. A retry after success hits the existing-bid check instead of
-- double-deducting. p_credit_cost from the client is cross-checked, never
-- trusted.
create or replace function public.place_bid_with_credits(
  p_project_id uuid,
  p_bid_amount integer,
  p_timeline_days integer,
  p_message text,
  p_credit_cost integer
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tier text;
  v_cost integer;
  v_bid_id uuid;
begin
  select lower(coalesce(project_tier, 'essentials')) into v_tier
  from public.projects where id = p_project_id;

  if v_tier is null then
    raise exception 'Project not found';
  end if;

  v_cost := case
    when v_tier in ('essentials', 'essential', 'economy') then 1
    when v_tier = 'premium' then 2
    when v_tier = 'luxury' then 5
    else 1
  end;

  if p_credit_cost is distinct from v_cost then
    raise exception 'Credit cost mismatch for this project tier';
  end if;

  if exists (
    select 1 from public.bids
    where project_id = p_project_id and designer_id = auth.uid()
  ) then
    raise exception 'You have already placed a bid on this project';
  end if;

  update public.profiles
  set bid_credits = bid_credits - v_cost,
      updated_at = now()
  where id = auth.uid() and role = 'designer' and bid_credits >= v_cost;

  if not found then
    raise exception 'Insufficient bid credits';
  end if;

  insert into public.bids (project_id, designer_id, bid_amount, timeline_days, message, status, razorpay_payment_id)
  values (p_project_id, auth.uid(), p_bid_amount, p_timeline_days, p_message, 'pending', 'bid_credit_' || extract(epoch from now())::bigint)
  returning id into v_bid_id;

  insert into public.credit_transactions (designer_id, delta, reason, reference)
  values (auth.uid(), -v_cost, 'bid_spend', 'bid:' || v_bid_id::text)
  on conflict (reference) do nothing;

  return v_bid_id;
end;
$$;

grant execute on function public.place_bid_with_credits(uuid, integer, integer, text, integer) to authenticated;

-- 7. Close the legacy mint holes. After this migration the app uses
-- grant_paid_credits (server), grant_free_credits_if_eligible and
-- place_bid_with_credits; legacy RPCs must not be callable by designers.
-- NOTE: apply this section only together with deploying this branch,
-- otherwise the old live Buy Bids/bid pages break.
revoke execute on function public.add_bid_credits(integer) from authenticated;
revoke execute on function public.refund_bid_credit() from authenticated;
revoke execute on function public.consume_bid_credit() from authenticated;

notify pgrst, 'reload schema';

-- Pending decisions (not in this migration):
-- - Max 5 bids per project: enforce inside place_bid_with_credits with a
--   count check + advisory lock per project once Prem approves.
-- - Paid credit expiry (6 months) and refund rules (fake/cancelled/no
--   homeowner response in 7 days): need credit lots with expiry dates and
--   a refund job; credit_transactions above is the ledger foundation.
