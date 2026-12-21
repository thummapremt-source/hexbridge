-- HexBridge Phase 7: paid Bid Credit grant without the Supabase service key.
-- DRAFT — DO NOT APPLY LIVE WITHOUT PREM'S EXPLICIT APPROVAL.
-- Prepared 21 Dec 2026.
--
-- Why: /api/razorpay and /api/razorpay/webhook used SUPABASE_SERVICE_ROLE_KEY
-- for two things: reading the designer's profile and calling
-- grant_paid_credits (service_role only). The service key bypasses every
-- rule in the database, so a leak or a wrong key value is a full-database
-- incident. This file lets the app grant paid credits without it.
--
-- How:
--   The server verifies the payment with Razorpay first (checkout signature,
--   payment + order fetched from Razorpay, captured, INR, amount, pack,
--   designer). Only then does it sign a one-time grant voucher. The signing
--   key is DERIVED on the server from the Razorpay key secret that is
--   already in Vercel (HMAC of a fixed label), so nobody creates, sees or
--   pastes a new secret. A signed-in HexBridge admin presses one button
--   (Admin Panel -> Payments setup); the server sends the derived key
--   straight to set_payment_grant_secret(), an admin-only function that
--   stores it in Supabase Vault. The value never goes through chat, GitHub,
--   logs or the browser. If the Razorpay secret is ever rotated, the key
--   no longer matches and payments fail closed until an admin presses the
--   button again.
--
-- What this adds, in one transaction:
--   1. Preflight: tables, columns, unique ledger reference, Vault, pgcrypto.
--   2. public.grant_paid_credits_signed(...): SECURITY DEFINER, search_path ''.
--      Checks, in order: fields present, Razorpay ID formats, signed-in
--      caller (if any) is the designer, voucher not older than 15 minutes,
--      pack/credits pair is a published pack, amount positive, secret
--      configured, HMAC-SHA256 signature matches, order not already paid by
--      another payment. Then grants once per payment ID (ledger reference
--      'razorpay:<payment id>', unique) and returns the balance. A repeat
--      call for the same payment returns the balance without granting again.
--      Callable by anon (webhook, no user) and authenticated (browser flow);
--      a valid signature is required either way.
--   3. public.payment_grant_ready(p_probe): lets the server confirm, before
--      creating a Razorpay order, that its key matches the Vault secret,
--      so no one is charged while the grant path is broken. Authenticated
--      only. Returns true/false, never the secret.
--   4. public.set_payment_grant_secret(p_secret): admin only (is_hexbridge_admin
--      from the signed-in JWT). Creates or replaces the Vault secret. Not
--      callable by anon, designers or homeowners. Returns nothing.
--
-- Not changed: grant_paid_credits (still service_role only; nothing in the
-- app calls it after this PR), pricing, credit_transactions,
-- payment_orders, profiles, place_bid_with_credits, free credits.
--
-- After applying (no secret handling by hand):
--   1. Deploy the app PR.
--   2. Sign in as the admin and open Admin Panel -> Payments setup ->
--      "Connect payments". It shows "Ready" when the database and the
--      server agree. Until then, orders are refused and nobody is charged.
--
-- Read-only checks after applying:
--   select proname, prosecdef, proconfig from pg_proc
--     where proname in ('grant_paid_credits_signed', 'payment_grant_ready');
--   select grantee, privilege_type from information_schema.routine_privileges
--     where routine_schema = 'public'
--       and routine_name in ('grant_paid_credits_signed', 'payment_grant_ready')
--     order by 1, 2;
--   select count(*) from vault.secrets where name = 'hexbridge_payment_grant_secret';
--     -- expect 0 before "Connect payments", 1 after (a count only, never the value)
--
-- Rollback:
--   drop function if exists public.grant_paid_credits_signed(uuid, text, text, text, integer, integer, bigint, text);
--   drop function if exists public.payment_grant_ready(text);
--   drop function if exists public.set_payment_grant_secret(text);
--   (optional) delete the Vault secret named hexbridge_payment_grant_secret
--   (and redeploy the previous app version, which uses the service key)

begin;

do $$
declare
  v_col text;
  v_missing text[] := '{}';
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.credit_transactions') is null
     or to_regclass('public.payment_orders') is null then
    raise exception 'Phase 7: profiles, credit_transactions or payment_orders missing.';
  end if;
  foreach v_col in array array[
    'credit_transactions.designer_id', 'credit_transactions.delta', 'credit_transactions.reason',
    'credit_transactions.reference', 'credit_transactions.package_id', 'credit_transactions.amount_paise',
    'payment_orders.user_id', 'payment_orders.designer_id', 'payment_orders.kind',
    'payment_orders.package_name', 'payment_orders.package_id', 'payment_orders.credits',
    'payment_orders.amount_paise', 'payment_orders.razorpay_order_id', 'payment_orders.razorpay_payment_id',
    'payment_orders.status', 'payment_orders.paid_at', 'payment_orders.updated_at',
    'profiles.bid_credits', 'profiles.role', 'profiles.updated_at'
  ]
  loop
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = split_part(v_col, '.', 1)
        and column_name = split_part(v_col, '.', 2)
    ) then
      v_missing := v_missing || v_col;
    end if;
  end loop;
  if array_length(v_missing, 1) > 0 then
    raise exception 'Phase 7: missing columns: %', array_to_string(v_missing, ', ');
  end if;
  if not exists (
    select 1 from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = 'public.credit_transactions'::regclass
      and i.indisunique and i.indnatts = 1 and a.attname = 'reference'
  ) then
    raise exception 'Phase 7: credit_transactions.reference must be unique (one grant per payment).';
  end if;
  if not exists (
    select 1 from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = 'public.payment_orders'::regclass
      and i.indisunique and i.indnatts = 1 and a.attname = 'razorpay_payment_id'
  ) then
    raise exception 'Phase 7: payment_orders.razorpay_payment_id must be unique.';
  end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'Phase 7: Supabase Vault (vault.decrypted_secrets) is not available.';
  end if;
  if to_regprocedure('vault.create_secret(text, text, text, uuid)') is null
     or to_regprocedure('vault.update_secret(uuid, text, text, text, uuid)') is null then
    raise exception 'Phase 7: Vault create_secret/update_secret not found.';
  end if;
  if to_regprocedure('public.is_hexbridge_admin()') is null then
    raise exception 'Phase 7: public.is_hexbridge_admin() missing (apply security-phase1-fixes.sql first).';
  end if;
  if to_regprocedure('extensions.hmac(bytea, bytea, text)') is null then
    raise exception 'Phase 7: pgcrypto hmac() not found in schema extensions.';
  end if;
end;
$$;

-- Internal: the Vault secret, or null when missing/too short. Not callable
-- by API roles.
create or replace function public.payment_grant_secret()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.decrypted_secret
  from vault.decrypted_secrets s
  where s.name = 'hexbridge_payment_grant_secret'
    and length(s.decrypted_secret) >= 32
  order by s.created_at desc
  limit 1;
$$;

revoke all on function public.payment_grant_secret() from public, anon, authenticated;

create or replace function public.grant_paid_credits_signed(
  p_designer_id uuid,
  p_payment_id text,
  p_order_id text,
  p_package_id text,
  p_credits integer,
  p_amount_paise integer,
  p_issued_at bigint,
  p_signature text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_now bigint := extract(epoch from now())::bigint;
  v_pack_credits integer;
  v_secret text;
  v_message text;
  v_expected text;
  v_existing_designer uuid;
  v_balance integer;
begin
  if p_designer_id is null or p_payment_id is null or p_order_id is null
     or p_package_id is null or p_credits is null or p_amount_paise is null
     or p_issued_at is null or p_signature is null then
    raise exception 'grant_missing_fields';
  end if;
  if p_payment_id !~ '^pay_[A-Za-z0-9]{8,40}$' or p_order_id !~ '^order_[A-Za-z0-9]{8,40}$' then
    raise exception 'grant_bad_reference';
  end if;
  if v_caller is not null and v_caller <> p_designer_id then
    raise exception 'grant_wrong_designer';
  end if;
  if p_issued_at > v_now + 60 or p_issued_at < v_now - 900 then
    raise exception 'grant_expired';
  end if;

  -- Published packs (lib/pricing.js CREDIT_PACKAGES). Checked by
  -- scripts/check-razorpay.mjs so the two cannot drift silently.
  v_pack_credits := case p_package_id
    when 'starter' then 10
    when 'pro' then 25
    when 'premium' then 50
  end;
  if v_pack_credits is null or p_credits <> v_pack_credits then
    raise exception 'grant_bad_package';
  end if;
  if p_amount_paise <= 0 then
    raise exception 'grant_bad_amount';
  end if;

  v_secret := public.payment_grant_secret();
  if v_secret is null then
    raise exception 'grant_not_configured';
  end if;

  v_message := concat_ws('|',
    'hexbridge-grant-v1', p_designer_id::text, p_payment_id, p_order_id,
    p_package_id, p_credits::text, p_amount_paise::text, 'INR', p_issued_at::text);
  v_expected := encode(
    extensions.hmac(convert_to(v_message, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'),
    'hex');
  if p_signature !~ '^[0-9a-f]{64}$' or v_expected <> p_signature then
    raise exception 'grant_bad_signature';
  end if;

  -- One paid grant per Razorpay order.
  if exists (
    select 1 from public.payment_orders o
    where o.razorpay_order_id = p_order_id
      and o.status = 'paid'
      and o.razorpay_payment_id is distinct from p_payment_id
  ) then
    raise exception 'grant_order_already_paid';
  end if;

  insert into public.credit_transactions (designer_id, delta, reason, reference, package_id, amount_paise)
  values (p_designer_id, p_credits, 'purchase', 'razorpay:' || p_payment_id, p_package_id, p_amount_paise)
  on conflict (reference) do nothing;

  if not found then
    select t.designer_id into v_existing_designer
    from public.credit_transactions t
    where t.reference = 'razorpay:' || p_payment_id;
    if v_existing_designer is distinct from p_designer_id then
      raise exception 'grant_wrong_designer';
    end if;
    select p.bid_credits into v_balance from public.profiles p where p.id = p_designer_id;
    return jsonb_build_object('granted', false, 'already_granted', true, 'balance', coalesce(v_balance, 0));
  end if;

  insert into public.payment_orders (
    user_id, designer_id, kind, package_name, package_id, credits,
    amount_paise, razorpay_order_id, razorpay_payment_id, status, paid_at, updated_at
  )
  values (
    p_designer_id, p_designer_id, 'bid_package', p_package_id, p_package_id, p_credits,
    p_amount_paise, p_order_id, p_payment_id, 'paid', now(), now()
  )
  on conflict (razorpay_payment_id) do update
    set status = 'paid',
        paid_at = coalesce(public.payment_orders.paid_at, now()),
        updated_at = now();

  update public.profiles p
  set bid_credits = coalesce(p.bid_credits, 0) + p_credits,
      updated_at = now()
  where p.id = p_designer_id and p.role = 'designer'
  returning p.bid_credits into v_balance;

  if v_balance is null then
    raise exception 'grant_not_designer';
  end if;

  return jsonb_build_object('granted', true, 'already_granted', false, 'balance', v_balance);
end;
$$;

revoke all on function public.grant_paid_credits_signed(uuid, text, text, text, integer, integer, bigint, text) from public;
grant execute on function public.grant_paid_credits_signed(uuid, text, text, text, integer, integer, bigint, text) to anon, authenticated;

-- True only when the server's secret matches the Vault secret. The probe is
-- HMAC-SHA256(secret, 'hexbridge-grant-ready-v1') in hex.
create or replace function public.payment_grant_ready(p_probe text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_secret text := public.payment_grant_secret();
begin
  if v_secret is null or p_probe is null then
    return false;
  end if;
  return encode(
    extensions.hmac(convert_to('hexbridge-grant-ready-v1', 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'),
    'hex') = p_probe;
end;
$$;

revoke all on function public.payment_grant_ready(text) from public, anon;
grant execute on function public.payment_grant_ready(text) to authenticated;

-- Admin-only: store or replace the signing key in Vault. The caller must
-- hold an admin JWT (app_metadata.role = 'admin'). Never returns the value.
create or replace function public.set_payment_grant_secret(p_secret text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_hexbridge_admin() then
    raise exception 'grant_admin_only';
  end if;
  if p_secret is null or length(p_secret) < 32 or length(p_secret) > 256 then
    raise exception 'grant_secret_invalid';
  end if;
  select s.id into v_id
  from vault.secrets s
  where s.name = 'hexbridge_payment_grant_secret'
  order by s.created_at desc
  limit 1;
  if v_id is null then
    perform vault.create_secret(p_secret, 'hexbridge_payment_grant_secret',
      'HexBridge paid-credit grant signing key (derived on the server, set by an admin)');
  else
    perform vault.update_secret(v_id, p_secret, 'hexbridge_payment_grant_secret',
      'HexBridge paid-credit grant signing key (derived on the server, set by an admin)');
  end if;
end;
$$;

revoke all on function public.set_payment_grant_secret(text) from public, anon;
grant execute on function public.set_payment_grant_secret(text) to authenticated;

notify pgrst, 'reload schema';

commit;
