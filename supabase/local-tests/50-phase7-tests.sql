-- LOCAL TEST ONLY. Never run against a live database.
-- Run through supabase/local-tests/run-all.sh (applies every SQL file in
-- order, including phase7-payment-grant-signed.sql, then this file).
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false); end $$;
create or replace function pg_temp.ok(c boolean, label text) returns void language plpgsql as $$
begin if not c then raise exception 'FAIL: %', label; end if; raise notice 'ok - %', label; end $$;
-- Mirrors lib/server/razorpayCredits.js signGrant(); the run script also
-- checks that Node and Postgres produce the same signature.
create or replace function pg_temp.sign(d uuid, pay text, ord text, pack text, cr int, amt int, iat bigint, secret text)
returns text language sql as $$
  select encode(extensions.hmac(convert_to(concat_ws('|','hexbridge-grant-v1', d::text, pay, ord, pack, cr::text, amt::text, 'INR', iat::text), 'UTF8'),
                                convert_to(secret, 'UTF8'), 'sha256'), 'hex') $$;
-- Expect a specific error from a call; returns the message.
create or replace function pg_temp.err(sql text) returns text language plpgsql as $$
begin execute sql; return 'no error';
exception when others then return sqlerrm; end $$;

-- Setup exactly as production does it: an admin calls the admin-only function.
set role authenticated;
select set_config('request.jwt.claim.sub', 'e7000000-0000-4000-8000-000000000001', false);
select set_config('request.jwt.claims', '{"app_metadata":{"role":"admin"}}', false);
select public.set_payment_grant_secret('local-test-secret-0123456789abcdef0123456789abcdef');
reset role;
select set_config('request.jwt.claims', '{}', false);

insert into auth.users(id) values
 ('d7000000-0000-4000-8000-00000000000a'), ('d7000000-0000-4000-8000-00000000000b'), ('a7000000-0000-4000-8000-000000000001');
insert into public.profiles(id, full_name, role) values
 ('d7000000-0000-4000-8000-00000000000a','Designer A','designer'),
 ('d7000000-0000-4000-8000-00000000000b','Designer B','designer'),
 ('a7000000-0000-4000-8000-000000000001','Home','homeowner')
on conflict (id) do update set full_name = excluded.full_name, role = excluded.role;
update public.profiles set bid_credits = 12 where id = 'd7000000-0000-4000-8000-00000000000a';
update public.profiles set bid_credits = 0 where id in ('d7000000-0000-4000-8000-00000000000b','a7000000-0000-4000-8000-000000000001');

do $$
declare
  S text := 'local-test-secret-0123456789abcdef0123456789abcdef';
  A uuid := 'd7000000-0000-4000-8000-00000000000a';
  B uuid := 'd7000000-0000-4000-8000-00000000000b';
  H uuid := 'a7000000-0000-4000-8000-000000000001';
  t bigint := extract(epoch from now())::bigint;
  r jsonb; e text; n int;
  call text;
begin
  -- Who may store the signing key: admin only.
  execute 'set local role authenticated';
  perform pg_temp.as_user(A);
  perform pg_temp.ok(pg_temp.err('select public.set_payment_grant_secret(''designer-tries-0123456789abcdef0123456789abcdef'')') = 'grant_admin_only',
                     'designer cannot set the signing key');
  perform pg_temp.as_user(H);
  perform pg_temp.ok(pg_temp.err('select public.set_payment_grant_secret(''homeowner-tries-0123456789abcdef0123456789abcdef'')') = 'grant_admin_only',
                     'homeowner cannot set the signing key');
  perform set_config('request.jwt.claims', '{"app_metadata":{"role":"admin"}}', false);
  perform pg_temp.ok(pg_temp.err('select public.set_payment_grant_secret(''short'')') = 'grant_secret_invalid', 'admin: too-short key rejected');
  perform set_config('request.jwt.claims', '{"user_metadata":{"role":"admin"}}', false);
  perform pg_temp.ok(pg_temp.err('select public.set_payment_grant_secret(''self-made-admin-0123456789abcdef0123456789abcdef'')') = 'grant_admin_only',
                     'user_metadata role "admin" is not enough (only app_metadata counts)');
  perform set_config('request.jwt.claims', '{}', false);
  execute 'set local role anon';
  perform pg_temp.as_user(null);
  perform pg_temp.ok(pg_temp.err('select public.set_payment_grant_secret(''anon-tries-0123456789abcdef0123456789abcdef'')') like 'permission denied%',
                     'anon cannot call set_payment_grant_secret');
  execute 'reset role';
  perform pg_temp.ok((select count(*) from vault.secrets where name = 'hexbridge_payment_grant_secret') = 1, 'exactly one signing key stored, unchanged by the refused calls');

  -- Browser flow: signed-in designer A, valid voucher.
  execute 'set local role authenticated';
  execute 'set local role authenticated';
  perform pg_temp.as_user(A);
  r := public.grant_paid_credits_signed(A, 'pay_TESTA0000000001', 'order_TESTA000000001', 'starter', 10, 49900, t,
         pg_temp.sign(A, 'pay_TESTA0000000001', 'order_TESTA000000001', 'starter', 10, 49900, t, S));
  perform pg_temp.ok((r->>'granted')::boolean and (r->>'balance')::int = 22, 'designer: valid voucher grants 10 credits (12 -> 22)');

  r := public.grant_paid_credits_signed(A, 'pay_TESTA0000000001', 'order_TESTA000000001', 'starter', 10, 49900, t,
         pg_temp.sign(A, 'pay_TESTA0000000001', 'order_TESTA000000001', 'starter', 10, 49900, t, S));
  perform pg_temp.ok(not (r->>'granted')::boolean and (r->>'already_granted')::boolean and (r->>'balance')::int = 22,
                     'same payment again: no second grant, balance stays 22');

  -- Designer B tries to use A's voucher, and to claim A's payment with a voucher of their own.
  perform pg_temp.as_user(B);
  e := pg_temp.err(format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 10, 49900, %s, %L)',
         A, 'pay_TESTA0000000002', 'order_TESTA000000002', 'starter', t,
         pg_temp.sign(A, 'pay_TESTA0000000002', 'order_TESTA000000002', 'starter', 10, 49900, t, S)));
  perform pg_temp.ok(e = 'grant_wrong_designer', 'another signed-in user cannot redeem a voucher for designer A');
  e := pg_temp.err(format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 10, 49900, %s, %L)',
         B, 'pay_TESTA0000000001', 'order_TESTA000000001', 'starter', t,
         pg_temp.sign(B, 'pay_TESTA0000000001', 'order_TESTA000000001', 'starter', 10, 49900, t, S)));
  perform pg_temp.ok(e = 'grant_wrong_designer', 'a payment already credited to A cannot be credited to B');

  -- Tampering.
  perform pg_temp.as_user(A);
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 50, 49900, %s, %L)',
         A, 'pay_TESTA0000000003', 'order_TESTA000000003', 'premium', t,
         pg_temp.sign(A, 'pay_TESTA0000000003', 'order_TESTA000000003', 'starter', 10, 49900, t, S));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_bad_signature', 'changing pack/credits after signing is rejected');
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 50, 49900, %s, %L)',
         A, 'pay_TESTA0000000003', 'order_TESTA000000003', 'starter', t,
         pg_temp.sign(A, 'pay_TESTA0000000003', 'order_TESTA000000003', 'starter', 50, 49900, t, S));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_bad_package', 'Starter pack with 50 credits is rejected even if signed');
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 10, 49900, %s, %L)',
         A, 'pay_TESTA0000000003', 'order_TESTA000000003', 'starter', t,
         pg_temp.sign(A, 'pay_TESTA0000000003', 'order_TESTA000000003', 'starter', 10, 49900, t, 'wrong-secret-0123456789abcdef0123456789'));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_bad_signature', 'voucher signed with a different secret is rejected');
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 10, 49900, %s, %L)',
         A, 'pay_TESTA0000000003', 'order_TESTA000000003', 'starter', t - 3600,
         pg_temp.sign(A, 'pay_TESTA0000000003', 'order_TESTA000000003', 'starter', 10, 49900, t - 3600, S));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_expired', 'voucher older than 15 minutes is rejected');
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 10, 49900, %s, %L)',
         A, 'not-a-payment', 'order_TESTA000000003', 'starter', t, repeat('0', 64));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_bad_reference', 'malformed payment ID is rejected');

  -- Same order, different payment, after the order is paid.
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 10, 49900, %s, %L)',
         A, 'pay_TESTA0000000009', 'order_TESTA000000001', 'starter', t,
         pg_temp.sign(A, 'pay_TESTA0000000009', 'order_TESTA000000001', 'starter', 10, 49900, t, S));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_order_already_paid', 'a paid order cannot be credited again via another payment');

  -- Homeowner account: correctly signed voucher still cannot receive credits, and nothing is left behind.
  perform pg_temp.as_user(H);
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 10, 49900, %s, %L)',
         H, 'pay_TESTH0000000001', 'order_TESTH000000001', 'starter', t,
         pg_temp.sign(H, 'pay_TESTH0000000001', 'order_TESTH000000001', 'starter', 10, 49900, t, S));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_not_designer', 'homeowner account cannot receive Bid Credits');
  execute 'reset role';
  perform pg_temp.ok(not exists (select 1 from public.credit_transactions where reference = 'razorpay:pay_TESTH0000000001')
                     and not exists (select 1 from public.payment_orders where razorpay_payment_id = 'pay_TESTH0000000001'),
                     'rejected grant leaves no ledger or order row');

  -- Webhook flow: no signed-in user (anon), valid voucher.
  execute 'set local role anon';
  perform pg_temp.as_user(null);
  r := public.grant_paid_credits_signed(B, 'pay_TESTB0000000001', 'order_TESTB000000001', 'pro', 25, 99900, t,
         pg_temp.sign(B, 'pay_TESTB0000000001', 'order_TESTB000000001', 'pro', 25, 99900, t, S));
  perform pg_temp.ok((r->>'granted')::boolean and (r->>'balance')::int = 25, 'webhook (anon): valid voucher grants 25 credits to B');
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 50, 179900, %s, %L)',
         B, 'pay_TESTB0000000002', 'order_TESTB000000002', 'premium', t, repeat('a', 64));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_bad_signature', 'anon without a valid signature gets nothing');
  perform pg_temp.ok(pg_temp.err('select public.payment_grant_ready(''x'')') like 'permission denied%', 'anon cannot call payment_grant_ready');
  perform pg_temp.ok(pg_temp.err('select public.payment_grant_secret()') like 'permission denied%', 'anon cannot read the grant secret');
  perform pg_temp.ok(pg_temp.err('select count(*) from vault.decrypted_secrets') like 'permission denied%', 'anon cannot read Vault');

  -- Authenticated: readiness probe, no direct secret, no old service-only function.
  execute 'set local role authenticated';
  perform pg_temp.as_user(A);
  perform pg_temp.ok(public.payment_grant_ready(encode(extensions.hmac(convert_to('hexbridge-grant-ready-v1','UTF8'), convert_to(S,'UTF8'), 'sha256'), 'hex')),
                     'readiness probe: true when server and Vault secrets match');
  perform pg_temp.ok(not public.payment_grant_ready(repeat('0', 64)), 'readiness probe: false for a different secret');
  perform pg_temp.ok(pg_temp.err('select public.payment_grant_secret()') like 'permission denied%', 'signed-in user cannot read the grant secret');
  perform pg_temp.ok(pg_temp.err(format('select public.grant_paid_credits(%L::uuid, 10, ''pay_x'', ''starter'', 49900, ''order_x'')', A)) like 'permission denied%',
                     'signed-in user still cannot call the old service-only grant');
  perform pg_temp.ok(pg_temp.err(format('insert into public.credit_transactions(designer_id, delta, reason, reference) values (%L, 50, ''purchase'', ''razorpay:pay_fake'')', A)) <> 'no error',
                     'signed-in user cannot write the credit ledger directly');

  -- Key replacement (e.g. after the Razorpay secret changes): admin re-runs setup.
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', '{"app_metadata":{"role":"admin"}}', false);
  perform public.set_payment_grant_secret('rotated-secret-0123456789abcdef0123456789abcdef');
  perform set_config('request.jwt.claims', '{}', false);
  perform pg_temp.as_user(A);
  perform pg_temp.ok(not public.payment_grant_ready(encode(extensions.hmac(convert_to('hexbridge-grant-ready-v1','UTF8'), convert_to(S,'UTF8'), 'sha256'), 'hex')),
                     'after replacement the old key no longer matches (fails closed)');
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 10, 49900, %s, %L)',
         A, 'pay_TESTA0000000006', 'order_TESTA000000006', 'starter', t,
         pg_temp.sign(A, 'pay_TESTA0000000006', 'order_TESTA000000006', 'starter', 10, 49900, t, S));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_bad_signature', 'voucher signed with the old key is rejected after replacement');
  perform pg_temp.ok(public.payment_grant_ready(encode(extensions.hmac(convert_to('hexbridge-grant-ready-v1','UTF8'), convert_to('rotated-secret-0123456789abcdef0123456789abcdef','UTF8'), 'sha256'), 'hex')),
                     'readiness true again with the new key');
  execute 'reset role';
  perform pg_temp.ok((select count(*) from vault.secrets where name = 'hexbridge_payment_grant_secret') = 1, 'replacement updates the stored key, not a second copy');
  delete from vault.secrets where name = 'hexbridge_payment_grant_secret';

  -- Secret missing: grants and readiness fail closed.
  execute 'reset role';
  delete from vault.secrets where name = 'hexbridge_payment_grant_secret';
  execute 'set local role authenticated';
  call := format('select public.grant_paid_credits_signed(%L::uuid, %L, %L, %L, 10, 49900, %s, %L)',
         A, 'pay_TESTA0000000005', 'order_TESTA000000005', 'starter', t,
         pg_temp.sign(A, 'pay_TESTA0000000005', 'order_TESTA000000005', 'starter', 10, 49900, t, S));
  perform pg_temp.ok(pg_temp.err(call) = 'grant_not_configured', 'no Vault secret: grant refused');
  perform pg_temp.ok(not public.payment_grant_ready(encode(extensions.hmac(convert_to('hexbridge-grant-ready-v1','UTF8'), convert_to(S,'UTF8'), 'sha256'), 'hex')),
                     'no Vault secret: readiness false (server will not create orders)');
  execute 'reset role';

  select count(*) into n from public.credit_transactions where reference like 'razorpay:pay_TEST%';
  perform pg_temp.ok(n = 2, 'exactly 2 purchase ledger rows overall (A once, B once)');
  perform pg_temp.ok((select bid_credits from public.profiles where id = A) = 22 and (select bid_credits from public.profiles where id = B) = 25,
                     'final balances: A 22, B 25');
end $$;
