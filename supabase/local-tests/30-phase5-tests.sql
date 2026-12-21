-- LOCAL TEST ONLY. Never run against the live Supabase project.
-- Phase 5 checks (7). Run on a local copy built like supabase/local-tests/run-phase4.sh (PR #15), then apply phase5-homeowner-names-designers-only.sql.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
      perform set_config('request.jwt.claim.role', 'authenticated', false); end $$;
create or replace function pg_temp.ok(c boolean, label text) returns void language plpgsql as $$
begin if not c then raise exception 'FAIL: %', label; end if; raise notice 'ok - %', label; end $$;
insert into auth.users(id) values ('a0000000-0000-4000-8000-000000000001'),('a0000000-0000-4000-8000-000000000002'),
 ('d0000000-0000-4000-8000-000000000001'),('d0000000-0000-4000-8000-000000000003'),('e0000000-0000-4000-8000-000000000001');
insert into public.profiles(id, full_name, role) values
 ('a0000000-0000-4000-8000-000000000001','Home One','homeowner'),('a0000000-0000-4000-8000-000000000002','Home Two','homeowner'),
 ('d0000000-0000-4000-8000-000000000001','Verified D','designer'),('d0000000-0000-4000-8000-000000000003','Unverified D','designer'),
 ('e0000000-0000-4000-8000-000000000001','Admin','homeowner')
on conflict (id) do update set full_name = excluded.full_name, role = excluded.role;
update public.profiles set verification_status = 'verified' where id = 'd0000000-0000-4000-8000-000000000001';
insert into public.projects(id, homeowner_id, title, status) values
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','Open','open'),
 ('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000002','Assigned','assigned');
do $$
declare msg text;
begin
  execute 'set local role authenticated';
  perform pg_temp.as_user('d0000000-0000-4000-8000-000000000001');
  perform pg_temp.ok((select count(*) from public.get_open_project_homeowners()) = 1
    and (select full_name from public.get_open_project_homeowners()) = 'Home One', 'verified designer: sees the open project''s homeowner name only');
  perform pg_temp.as_user('d0000000-0000-4000-8000-000000000003');
  perform pg_temp.ok((select count(*) from public.get_open_project_homeowners()) = 1, 'unverified designer: still sees names (can browse open projects)');
  perform pg_temp.as_user('a0000000-0000-4000-8000-000000000002');
  perform pg_temp.ok((select count(*) from public.get_open_project_homeowners()) = 0, 'other homeowner: empty result, no error');
  perform pg_temp.as_user('a0000000-0000-4000-8000-000000000001');
  perform pg_temp.ok((select count(*) from public.get_open_project_homeowners()) = 0, 'project owner (homeowner): empty result');
  perform set_config('request.jwt.claims', '{"app_metadata":{"role":"admin"}}', false);
  perform pg_temp.as_user('e0000000-0000-4000-8000-000000000001');
  perform pg_temp.ok((select count(*) from public.get_open_project_homeowners()) = 1, 'admin: sees names');
  perform set_config('request.jwt.claims', '{}', false);
  perform pg_temp.as_user(null);
  begin perform public.get_open_project_homeowners(); raise exception 'FAIL: signed out';
  exception when raise_exception then get stacked diagnostics msg = message_text; if msg like 'FAIL%' then raise; end if;
    perform pg_temp.ok(msg = 'Please sign in.', 'signed out: Please sign in.'); end;
  execute 'reset role';
  execute 'set local role anon';
  begin perform public.get_open_project_homeowners(); raise exception 'FAIL: anon';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'anon role: no execute permission'); end;
end $$;
