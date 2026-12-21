-- LOCAL TEST ONLY. Never run against a live database.
-- Run with supabase/local-tests/run-phase4.sh style setup, then phase5 and phase6 SQL applied.
\set ON_ERROR_STOP 1
create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
      perform set_config('request.jwt.claim.role', 'authenticated', false); end $$;
create or replace function pg_temp.ok(c boolean, label text) returns void language plpgsql as $$
begin if not c then raise exception 'FAIL: %', label; end if; raise notice 'ok - %', label; end $$;

-- People: homeowner H, accepted designer DA, rejected designer DR, pending designer DP (other project), outsider O, admin AD.
insert into auth.users(id) values
 ('a0000000-0000-4000-8000-000000000001'),('d0000000-0000-4000-8000-00000000000a'),('d0000000-0000-4000-8000-00000000000b'),
 ('d0000000-0000-4000-8000-00000000000c'),('a0000000-0000-4000-8000-000000000009'),('e0000000-0000-4000-8000-000000000001');
insert into public.profiles(id, full_name, role) values
 ('a0000000-0000-4000-8000-000000000001','Home','homeowner'),('d0000000-0000-4000-8000-00000000000a','Accepted','designer'),
 ('d0000000-0000-4000-8000-00000000000b','Rejected','designer'),('d0000000-0000-4000-8000-00000000000c','Pending','designer'),
 ('a0000000-0000-4000-8000-000000000009','Outsider','homeowner'),('e0000000-0000-4000-8000-000000000001','Admin','homeowner')
on conflict (id) do update set full_name = excluded.full_name, role = excluded.role;
insert into public.projects(id, homeowner_id, title, status) values
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','Accepted project','assigned'),
 ('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','Open project','open');
insert into public.bids(project_id, designer_id, status) values
 ('b0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000a','accepted'),
 ('b0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000a','rejected'),
 ('b0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000b','rejected'),
 ('b0000000-0000-4000-8000-000000000002','d0000000-0000-4000-8000-00000000000c','pending');
-- A pre-existing message from before the outage (seeded as owner).
insert into public.messages(project_id, sender_id, receiver_id, message) values
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000a','Earlier message');

do $$
declare
  H uuid := 'a0000000-0000-4000-8000-000000000001';
  DA uuid := 'd0000000-0000-4000-8000-00000000000a';
  DR uuid := 'd0000000-0000-4000-8000-00000000000b';
  DP uuid := 'd0000000-0000-4000-8000-00000000000c';
  O uuid := 'a0000000-0000-4000-8000-000000000009';
  AD uuid := 'e0000000-0000-4000-8000-000000000001';
  P1 uuid := 'b0000000-0000-4000-8000-000000000001';
  P2 uuid := 'b0000000-0000-4000-8000-000000000002';
  m uuid; n int;
begin
  execute 'set local role authenticated';

  -- Homeowner <-> accepted designer: both directions.
  perform pg_temp.as_user(H);
  perform pg_temp.ok((select count(*) from public.messages where project_id = P1) = 1, 'homeowner reads the existing message');
  insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, H, DA, 'Hello designer') returning id into m;
  perform pg_temp.ok(m is not null, 'homeowner -> accepted designer: sent (and returned to the sender)');
  perform pg_temp.as_user(DA);
  perform pg_temp.ok((select count(*) from public.messages where project_id = P1) = 2, 'accepted designer reads both messages');
  insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, DA, H, 'Hello homeowner');
  perform pg_temp.ok(true, 'accepted designer -> homeowner: sent');
  update public.messages set is_read = true where receiver_id = DA;
  get diagnostics n = row_count;
  perform pg_temp.ok(n = 2, 'receiver marks messages as read');
  update public.messages set is_read = false where sender_id = DA;
  get diagnostics n = row_count;
  perform pg_temp.ok(n = 0, 'sender cannot change read state of own sent message');
  begin
    update public.messages set message = 'edited' where receiver_id = DA;
    raise exception 'FAIL: edit';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'message text cannot be edited (column privilege)'); end;
  begin
    delete from public.messages where receiver_id = DA;
    raise exception 'FAIL: delete';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'messages cannot be deleted'); end;

  -- Spoofing and wrong receivers.
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, H, DA, 'spoof');
    raise exception 'FAIL: spoof';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'cannot send as someone else (sender must be you)'); end;
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, DA, O, 'x');
    raise exception 'FAIL: other receiver';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'accepted designer -> unrelated user: blocked'); end;
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P2, DA, H, 'x');
    raise exception 'FAIL: other project';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'accepted designer on another project of the same homeowner: blocked'); end;
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, DA, H, '   ');
    raise exception 'FAIL: empty';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'empty message: blocked'); end;
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, DA, H, repeat('x', 2001));
    raise exception 'FAIL: long';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'message over 2000 characters: blocked'); end;

  -- Rejected designer on the same project.
  perform pg_temp.as_user(DR);
  perform pg_temp.ok((select count(*) from public.messages) = 0, 'rejected designer reads nothing');
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, DR, H, 'x');
    raise exception 'FAIL: rejected';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'rejected designer -> homeowner: blocked'); end;
  perform pg_temp.as_user(H);
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, H, DR, 'x');
    raise exception 'FAIL: to rejected';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'homeowner -> rejected designer: blocked'); end;

  -- Pending designer (open project).
  perform pg_temp.as_user(DP);
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P2, DP, H, 'x');
    raise exception 'FAIL: pending';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'pending designer -> homeowner: blocked'); end;
  perform pg_temp.as_user(H);
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P2, H, DP, 'x');
    raise exception 'FAIL: to pending';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'homeowner -> pending designer: blocked'); end;

  -- Outsider and admin (as a normal signed-in user).
  perform pg_temp.as_user(O);
  perform pg_temp.ok((select count(*) from public.messages) = 0, 'unrelated user reads nothing');
  perform set_config('request.jwt.claims', '{"app_metadata":{"role":"admin"}}', false);
  perform pg_temp.as_user(AD);
  perform pg_temp.ok((select count(*) from public.messages) = 0, 'admin account reads no private messages');
  perform set_config('request.jwt.claims', '{}', false);

  -- After acceptance is undone (bid no longer accepted), access closes.
  execute 'reset role';
  update public.bids set status = 'rejected' where project_id = P1 and designer_id = DA and status = 'accepted';
  execute 'set local role authenticated';
  perform pg_temp.as_user(DA);
  perform pg_temp.ok((select count(*) from public.messages) = 0, 'no accepted bid any more: designer reads nothing');
  execute 'reset role';
  update public.bids set status = 'accepted' where id = (select id from public.bids where project_id = P1 and designer_id = DA order by created_at limit 1);

  -- Anonymous (signed out).
  execute 'set local role anon';
  begin
    perform count(*) from public.messages;
    raise exception 'FAIL: anon read';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'signed out: no access'); end;
end $$;
