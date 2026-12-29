-- LOCAL TEST ONLY. Never run against a live database.
-- Checks supabase/sarvam-phase0-usage.sql (draft, NOT applied to Supabase).
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
      perform set_config('request.jwt.claim.role', 'authenticated', false); end $$;
create or replace function pg_temp.ok(c boolean, label text) returns void language plpgsql as $$
begin if not c then raise exception 'FAIL: %', label; end if; raise notice 'ok - %', label; end $$;

insert into auth.users(id) values ('a6000000-0000-4000-8000-000000000001'), ('a6000000-0000-4000-8000-000000000002');
insert into public.profiles(id, full_name, role) values
 ('a6000000-0000-4000-8000-000000000001', 'SARVAM-MOCK-TEST A', 'homeowner'),
 ('a6000000-0000-4000-8000-000000000002', 'SARVAM-MOCK-TEST B', 'homeowner')
on conflict (id) do update set role = excluded.role;

set role authenticated;
do $$
declare
  A uuid := 'a6000000-0000-4000-8000-000000000001';
  B uuid := 'a6000000-0000-4000-8000-000000000002';
  fp text := repeat('a', 64);
  r jsonb; first_id uuid; i int; n int; cost numeric;
begin
  perform pg_temp.as_user(A);
  for i in 1..5 loop
    r := public.sarvam_begin_job('stt', 'sarvam-mock-test-key-' || i, fp, 'saaras:v4', 'mock', 60, 'seconds');
    perform pg_temp.ok(r->>'kind' = 'started', 'voice job ' || i || ' started');
    if i = 1 then first_id := (r->>'request_id')::uuid; end if;
  end loop;
  r := public.sarvam_begin_job('stt', 'sarvam-mock-test-key-6', fp, 'saaras:v4', 'mock', 60, 'seconds');
  perform pg_temp.ok(r->>'kind' = 'cap_reached' and (r->>'cap')::int = 5, '6th voice job hits the cap of 5');

  r := public.sarvam_begin_job('stt', 'sarvam-mock-test-key-1', fp, 'saaras:v4', 'mock', 60, 'seconds');
  perform pg_temp.ok(r->>'kind' = 'in_flight', 'same key while running -> in_flight');
  r := public.sarvam_begin_job('stt', 'sarvam-mock-test-key-1', repeat('b', 64), 'saaras:v4', 'mock', 60, 'seconds');
  perform pg_temp.ok(r->>'kind' = 'key_reused', 'same key, different request -> key_reused');

  perform public.sarvam_finish_job(first_id, 'ok', 120);
  select estimated_rs_excl_gst into cost from public.sarvam_usage where request_id = first_id;
  perform pg_temp.ok(cost = 0.49, '60 s voice estimated at Rs 0.49 excl. GST (server-computed)');
  r := public.sarvam_begin_job('stt', 'sarvam-mock-test-key-1', fp, 'saaras:v4', 'mock', 60, 'seconds');
  perform pg_temp.ok(r->>'kind' = 'already_done', 'same key after finish -> already_done, not a new job');

  begin
    perform public.sarvam_begin_job('stt', 'sarvam-mock-test-key-long', fp, 'saaras:v4', 'mock', 181, 'seconds');
    perform pg_temp.ok(false, 'over 180 s refused');
  exception when sqlstate '22023' then perform pg_temp.ok(true, 'over 180 s refused'); end;

  begin
    insert into public.sarvam_usage(user_id, api, model, provider, units, unit_type, idempotency_key, fingerprint)
    values (A, 'stt', 'x', 'mock', 0, 'seconds', 'sarvam-mock-test-key-direct', fp);
    perform pg_temp.ok(false, 'direct insert refused');
  exception when insufficient_privilege then perform pg_temp.ok(true, 'direct insert refused (functions only)'); end;

  perform pg_temp.as_user(B);
  select count(*) into n from public.sarvam_usage;
  perform pg_temp.ok(n = 0, 'user B cannot see user A rows');
  begin
    perform public.sarvam_finish_job(first_id, 'ok', 1);
    perform pg_temp.ok(false, 'B cannot finish A job');
  exception when sqlstate 'P0002' then perform pg_temp.ok(true, 'B cannot finish A job'); end;
  r := public.sarvam_begin_job('stt', 'sarvam-mock-test-key-1', fp, 'saaras:v4', 'mock', 60, 'seconds');
  perform pg_temp.ok(r->>'kind' = 'started', 'caps and keys are per user');
  for i in 1..20 loop
    r := public.sarvam_begin_job('translate', 'sarvam-mock-test-tr-' || i, fp, 'mayura:v1', 'mock', 500, 'characters');
  end loop;
  r := public.sarvam_begin_job('translate', 'sarvam-mock-test-tr-21', fp, 'mayura:v1', 'mock', 500, 'characters');
  perform pg_temp.ok(r->>'kind' = 'cap_reached', 'translation cap of 20');

  perform pg_temp.as_user(null);
  begin
    perform public.sarvam_begin_job('stt', 'sarvam-mock-test-key-anon', fp, 'saaras:v4', 'mock', 5, 'seconds');
    perform pg_temp.ok(false, 'signed-out refused');
  exception when insufficient_privilege then perform pg_temp.ok(true, 'signed-out caller refused'); end;
end $$;
reset role;
set role anon;
do $$ begin
  perform public.sarvam_begin_job('stt', 'sarvam-mock-test-key-anon2', repeat('a', 64), 'saaras:v4', 'mock', 5, 'seconds');
  raise exception 'FAIL: anon could execute';
exception when insufficient_privilege then raise notice 'ok - anon role cannot execute the functions';
end $$;
reset role;
-- Clean up SARVAM-MOCK-TEST rows (throwaway DB is dropped anyway).
delete from public.sarvam_usage where idempotency_key like 'sarvam-mock-test-%';
delete from public.profiles where full_name like 'SARVAM-MOCK-TEST%';
do $$ declare n int; begin
  select count(*) into n from public.sarvam_usage; perform pg_temp.ok(n = 0, 'SARVAM-MOCK-TEST rows cleaned up');
end $$;
