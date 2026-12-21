-- NOTE (21 Dec 2026): historical script. Do NOT re-run after Security
-- Phase 1: it would recreate the old three-argument refund_tier_difference
-- (client-supplied tiers, profiles.role admin check) and older bid logic.
-- Current definitions live in supabase/security-phase1-fixes.sql.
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

drop policy if exists "Designers can view their own credit transactions" on public.credit_transactions;
create policy "Designers can view their own credit transactions"
on public.credit_transactions
for select
using (auth.uid() = designer_id);

-- 3. Payment orders (Razorpay), one row per payment id.
-- Live schema checked 19 Dec 2026: payment_orders already exists with
-- user_id/kind/package_name/paid_at and required razorpay_order_id.
-- Adapt it additively instead of assuming a fresh table.
create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('bid_package', 'bid_submission')),
  package_name text,
  credits integer check (credits is null or credits > 0),
  amount_paise bigint not null check (amount_paise > 0),
  razorpay_order_id text not null unique,
  razorpay_payment_id text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table public.payment_orders
  add column if not exists designer_id uuid references public.profiles(id) on delete cascade,
  add column if not exists package_id text,
  add column if not exists updated_at timestamptz not null default now();

update public.payment_orders
set designer_id = coalesce(designer_id, user_id),
    package_id = coalesce(package_id, package_name),
    updated_at = coalesce(updated_at, created_at, now())
where designer_id is null or package_id is null or updated_at is null;

create unique index if not exists payment_orders_razorpay_payment_id_key
  on public.payment_orders (razorpay_payment_id);

alter table public.payment_orders enable row level security;

drop policy if exists "Designers can view their own payment orders" on public.payment_orders;
create policy "Designers can view their own payment orders"
on public.payment_orders
for select
using (auth.uid() = designer_id or auth.uid() = user_id);

-- 4. Server-only paid grant. Called by /api/razorpay (PUT) with the
-- service-role key after signature verification. Idempotent on payment id:
-- replaying the same payment returns the current balance without re-granting.
create or replace function public.grant_paid_credits(
  p_designer_id uuid,
  p_credits integer,
  p_payment_reference text,
  p_package_id text,
  p_amount_paise integer,
  p_razorpay_order_id text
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

  insert into public.payment_orders (
    user_id, designer_id, kind, package_name, package_id, credits,
    amount_paise, razorpay_order_id, razorpay_payment_id, status, paid_at, updated_at
  )
  values (
    p_designer_id, p_designer_id, 'bid_package', p_package_id, p_package_id, p_credits,
    p_amount_paise, p_razorpay_order_id, p_payment_reference, 'paid', now(), now()
  )
  on conflict (razorpay_payment_id) do update
    set status = 'paid', paid_at = coalesce(public.payment_orders.paid_at, now()), updated_at = now();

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

revoke all on function public.grant_paid_credits(uuid, integer, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.grant_paid_credits(uuid, integer, text, text, integer, text) to service_role;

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

  insert into public.bids (project_id, designer_id, bid_amount, timeline_days, message, status, razorpay_payment_id, credits_spent)
  values (p_project_id, auth.uid(), p_bid_amount, p_timeline_days, p_message, 'pending', 'bid_credit_' || extract(epoch from now())::bigint, v_cost)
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

-- 8. Tier-misclassification protection (Prem, 19 Dec 2026).
-- Tier must come from scope + budget + finish, not homeowner choice alone.
-- Example: one wardrobe at ₹70–80k = Essentials (1 credit), labelled
-- single-item/small work. Tier bands live in lib/pricing.js
-- (suggestTier) and were confirmed by Prem on 19 Dec 2026, together
-- with the launch window starting 19 Dec 2026 for 3 months and
-- founding joiners keeping launch pricing for 6 months from joining.
alter table public.projects
  add column if not exists budget_rupees integer,
  add column if not exists scope_type text
    check (scope_type in ('single_item', 'one_room', 'full_home', 'commercial')),
  add column if not exists finish_level text
    check (finish_level in ('standard', 'premium', 'luxury')),
  add column if not exists suggested_tier text;

alter table public.bids
  add column if not exists credits_spent integer;

create table if not exists public.tier_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_tier text,
  reason text,
  status text not null default 'open' check (status in ('open', 'corrected', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

alter table public.tier_reports enable row level security;

drop policy if exists "Designers can report tier mismatch" on public.tier_reports;
create policy "Designers can report tier mismatch"
on public.tier_reports
for insert
with check (auth.uid() = reporter_id);

drop policy if exists "Reporters can view their own tier reports" on public.tier_reports;
create policy "Reporters can view their own tier reports"
on public.tier_reports
for select
using (auth.uid() = reporter_id);

-- 9. Credit-difference refund when Admin corrects a tier downwards.
-- Admin-only, idempotent per bid via credit_transactions reference.
create or replace function public.refund_tier_difference(
  p_project_id uuid,
  p_old_tier text,
  p_new_tier text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_cost integer;
  v_new_cost integer;
  v_diff integer;
  v_refunded integer := 0;
  v_bid record;
begin
  if not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Only admins can refund tier differences';
  end if;

  v_old_cost := case lower(coalesce(p_old_tier, 'essentials'))
    when 'premium' then 2 when 'luxury' then 5 else 1 end;
  v_new_cost := case lower(coalesce(p_new_tier, 'essentials'))
    when 'premium' then 2 when 'luxury' then 5 else 1 end;
  v_diff := v_old_cost - v_new_cost;

  if v_diff <= 0 then
    return 0;
  end if;

  for v_bid in
    select id, designer_id, coalesce(credits_spent, v_old_cost) as spent
    from public.bids where project_id = p_project_id
  loop
    if v_bid.spent > v_new_cost then
      insert into public.credit_transactions (designer_id, delta, reason, reference)
      values (v_bid.designer_id, v_bid.spent - v_new_cost, 'refund',
              'tier_correction:' || p_project_id::text || ':' || v_bid.id::text)
      on conflict (reference) do nothing;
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

grant execute on function public.refund_tier_difference(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
