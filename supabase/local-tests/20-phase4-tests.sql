-- LOCAL TEST ONLY. Phase 4 repeat bids + messaging checks (35).
-- Run via supabase/local-tests/run-phase4.sh
\set ON_ERROR_STOP 1
-- Test helpers (local only).
create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', p::text, false);
      perform set_config('request.jwt.claim.role', 'authenticated', false); end $$;
create or replace function pg_temp.ok(c boolean, label text) returns void language plpgsql as $$
begin if not c then raise exception 'FAIL: %', label; end if; raise notice 'ok - %', label; end $$;

-- Users: homeowner H, verified designers D1 D2, unverified D3, homeowner H2.
insert into auth.users(id) values
 ('a0000000-0000-4000-8000-000000000001'),('a0000000-0000-4000-8000-000000000002'),
 ('d0000000-0000-4000-8000-000000000001'),('d0000000-0000-4000-8000-000000000002'),('d0000000-0000-4000-8000-000000000003');
insert into public.profiles(id, full_name, phone, role) values
 ('a0000000-0000-4000-8000-000000000001','Home One','9876543210','homeowner'),
 ('a0000000-0000-4000-8000-000000000002','Home Two','9123456780','homeowner'),
 ('d0000000-0000-4000-8000-000000000001','Designer One','9000000001','designer'),
 ('d0000000-0000-4000-8000-000000000002','Designer Two','9000000002','designer'),
 ('d0000000-0000-4000-8000-000000000003','Designer Three','9000000003','designer')
on conflict (id) do update set full_name = excluded.full_name, phone = excluded.phone, role = excluded.role;
update public.profiles set verification_status = 'verified', bid_credits = 500
 where id in ('d0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002');
update public.profiles set bid_credits = 50 where id = 'd0000000-0000-4000-8000-000000000003';
insert into public.projects(id, homeowner_id, title, status, project_tier) values
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001','Essentials site','open','essentials'),
 ('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000001','Luxury site','open','luxury'),
 ('b0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000002','Other site','open','premium');

do $$
declare r jsonb; r2 jsonb; b1 uuid; i int; bal int; n int; led int;
  D1 uuid := 'd0000000-0000-4000-8000-000000000001';
  D2 uuid := 'd0000000-0000-4000-8000-000000000002';
  D3 uuid := 'd0000000-0000-4000-8000-000000000003';
  H uuid := 'a0000000-0000-4000-8000-000000000001';
  P1 uuid := 'b0000000-0000-4000-8000-000000000001';
  P2 uuid := 'b0000000-0000-4000-8000-000000000002';
  P3 uuid := 'b0000000-0000-4000-8000-000000000003';
  req uuid := gen_random_uuid();
  msg text;
begin
  -- run everything below as the API role
  execute 'set local role authenticated';
  perform pg_temp.as_user(D1);

  r := public.place_bid_with_credits(P1, 50000, 30, 'first', 1, req);
  perform pg_temp.ok((r->>'ok')::boolean and not (r->>'replayed')::boolean and (r->>'balance')::int = 499 and (r->>'bid_count')::int = 1, 'first bid: charged 1, balance 499');
  b1 := (r->>'bid_id')::uuid;

  r2 := public.place_bid_with_credits(P1, 50000, 30, 'first', 1, req);
  perform pg_temp.ok((r2->>'replayed')::boolean and (r2->>'bid_id')::uuid = b1 and (r2->>'balance')::int = 499, 'same request id (double click): same bid, no second charge');

  r2 := public.place_bid_with_credits(P1, 45000, 25, 'second', 1, gen_random_uuid());
  perform pg_temp.ok((r2->>'bid_id')::uuid <> b1 and (r2->>'balance')::int = 498 and (r2->>'bid_count')::int = 2, 'second bid same project: new row, charged again');

  begin
    perform public.place_bid_with_credits(P2, 1, 1, 'x', 1, req);
    raise exception 'FAIL: reusing a request id on another project must fail';
  exception when raise_exception then
    get stacked diagnostics msg = message_text;
    if msg like 'FAIL%' then raise; end if;
    perform pg_temp.ok(msg like 'This bid request was already used%', 'request id reused on another project: refused');
  end;

  -- 100 luxury bids on one project = 500 credits; D1 has 498 left -> 99 fit.
  for i in 1..99 loop
    r := public.place_bid_with_credits(P2, 100000 + i, 30, null, 5, gen_random_uuid());
  end loop;
  perform pg_temp.ok((r->>'balance')::int = 3 and (r->>'bid_count')::int = 99, '99 luxury bids on one site: 495 credits spent, balance 3');
  begin
    perform public.place_bid_with_credits(P2, 1, 1, null, 5, gen_random_uuid());
    raise exception 'FAIL: insufficient credits must fail';
  exception when raise_exception then
    get stacked diagnostics msg = message_text;
    if msg like 'FAIL%' then raise; end if;
    perform pg_temp.ok(msg = 'Insufficient bid credits.', 'insufficient credits: refused, nothing charged');
  end;
  begin
    perform public.place_bid_with_credits(P2, 1, 1, null, 1, gen_random_uuid());
    raise exception 'FAIL: wrong cost must fail';
  exception when raise_exception then
    get stacked diagnostics msg = message_text;
    if msg like 'FAIL%' then raise; end if;
    perform pg_temp.ok(msg like 'Credit cost mismatch%', 'tier cost mismatch: refused');
  end;

  select bid_credits into bal from public.profiles where id = D1;
  select count(*) into n from public.bids where designer_id = D1;
  select count(*) into led from public.credit_transactions where designer_id = D1 and reason = 'bid_spend';
  perform pg_temp.ok(bal = 3 and n = 101 and led = 101, 'ledger: one bid_spend per bid (101), balance matches');
  perform pg_temp.ok((select -sum(delta) from public.credit_transactions where designer_id = D1 and reason='bid_spend') = 497,
    'ledger total 497 = 500 - balance 3');
  perform pg_temp.ok(not exists (select 1 from public.bids b where designer_id = D1 and not exists (
      select 1 from public.credit_transactions t where t.reference = 'bid:' || b.id and t.delta = -b.credits_spent)),
    'every bid has a matching ledger row');

  -- Old 5-argument signature (live site before deploy) also allows repeats.
  perform pg_temp.as_user(D2);
  perform public.place_bid_with_credits(P1, 60000, 20, 'old client', 1);
  perform public.place_bid_with_credits(P1, 61000, 20, 'old client again', 1);
  perform pg_temp.ok((select count(*) from public.bids where designer_id = D2 and project_id = P1) = 2
     and (select bid_credits from public.profiles where id = D2) = 498, 'old 5-arg call: repeat bids allowed and charged');

  -- Unverified designer still blocked; own-project and homeowner blocked.
  perform pg_temp.as_user(D3);
  begin perform public.place_bid_with_credits(P1, 1, 1, null, 1, gen_random_uuid()); raise exception 'FAIL: unverified';
  exception when raise_exception then get stacked diagnostics msg = message_text; if msg like 'FAIL%' then raise; end if;
    perform pg_temp.ok(msg like 'Complete designer verification%', 'unverified designer: refused'); end;
  perform pg_temp.as_user(H);
  begin perform public.place_bid_with_credits(P1, 1, 1, null, 1, gen_random_uuid()); raise exception 'FAIL: homeowner';
  exception when raise_exception then get stacked diagnostics msg = message_text; if msg like 'FAIL%' then raise; end if;
    perform pg_temp.ok(msg = 'Only designers can place bids.', 'homeowner cannot bid'); end;

  -- Direct inserts still impossible (no insert policy).
  perform pg_temp.as_user(D1);
  begin
    insert into public.bids(project_id, designer_id, bid_amount, timeline_days, status) values (P1, D1, 1, 1, 'pending');
    raise exception 'FAIL: direct insert';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'direct bid insert denied by RLS'); end;

  -- Messaging before acceptance: blocked both ways.
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, D1, H, 'hi');
    raise exception 'FAIL: pending designer messaged';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'pending designer -> homeowner: blocked'); end;
  perform pg_temp.as_user(H);
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, H, D1, 'hi');
    raise exception 'FAIL: homeowner messaged pending';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'homeowner -> pending designer: blocked'); end;

  -- Homeowner accepts D1's second bid on P1.
  r := public.accept_bid(P1, (select id from public.bids where designer_id = D1 and project_id = P1 and message = 'second'));
  perform pg_temp.ok(r->>'code' = 'accepted', 'accept_bid on one of several bids by the same designer');
  perform pg_temp.ok((select count(*) from public.bids where project_id = P1 and status = 'accepted') = 1
    and (select count(*) from public.bids where project_id = P1 and status = 'pending') = 0,
    'other bids (incl. same designer''s first bid and D2''s) rejected');

  -- Homeowner sees one profile row per designer; phone only for accepted.
  perform pg_temp.ok((select count(*) from public.get_bid_designer_profiles(P1)) = 2, 'one profile row per designer (2 designers, 4 bids)');
  perform pg_temp.ok((select phone from public.get_bid_designer_profiles(P1) where id = D1) = '9000000001'
    and (select phone from public.get_bid_designer_profiles(P1) where id = D2) is null,
    'phone for accepted designer only');

  -- Messaging after acceptance: works both ways.
  insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, H, D1, 'Hello designer');
  perform pg_temp.ok(true, 'homeowner -> accepted designer: sent');
  perform pg_temp.as_user(D1);
  insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, D1, H, 'Hello homeowner');
  perform pg_temp.ok(true, 'accepted designer -> homeowner: sent');
  perform pg_temp.ok((select count(*) from public.messages where project_id = P1) = 2, 'accepted designer reads the thread');
  perform pg_temp.ok((select count(*) from public.get_conversation_counterparts(array[P1])) = 1, 'designer: conversation counterpart row');
  perform pg_temp.ok((select count(*) from public.bids b join public.projects p on p.id = b.project_id
     where b.status = 'accepted' and b.designer_id = D1) = 1, 'designer can list accepted bid with project (conversation list query)');
  -- Rejected designer still blocked and sees nothing.
  perform pg_temp.as_user(D2);
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, D2, H, 'me too');
    raise exception 'FAIL: rejected designer messaged';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'rejected designer -> homeowner: blocked'); end;
  perform pg_temp.ok((select count(*) from public.messages where project_id = P1) = 0, 'rejected designer cannot read the thread');
  perform pg_temp.ok((select count(*) from public.get_conversation_counterparts(array[P1])) = 0, 'rejected designer: no conversation');
  -- Designer cannot message a third party via the accepted project.
  perform pg_temp.as_user(D1);
  begin
    insert into public.messages(project_id, sender_id, receiver_id, message) values (P1, D1, 'a0000000-0000-4000-8000-000000000002', 'x');
    raise exception 'FAIL: wrong receiver';
  exception when insufficient_privilege then perform pg_temp.ok(true, 'accepted designer -> unrelated user: blocked'); end;
  -- Homeowner can open the conversation list query.
  perform pg_temp.as_user(H);
  perform pg_temp.ok((select count(*) from public.bids b join public.projects p on p.id = b.project_id
     where b.status = 'accepted' and p.homeowner_id = H) = 1, 'homeowner can list accepted bid with project');
  perform pg_temp.ok((select count(*) from public.get_conversation_counterparts(array[P1])) = 1, 'homeowner: conversation counterpart row');

  -- Homeowner cannot change client_request_id while rejecting.
  begin
    update public.bids set client_request_id = gen_random_uuid() where project_id = P2 and designer_id = D1 and message is null
      and id = (select id from public.bids where project_id = P2 limit 1);
    raise exception 'FAIL: request id changed';
  exception when raise_exception then get stacked diagnostics msg = message_text; if msg like 'FAIL%' then raise; end if;
    perform pg_temp.ok(true, 'client_request_id cannot be edited'); end;

  -- Refund still per bid and ledger-capped: correct P2 luxury -> essentials.
  execute 'reset role';
  update public.projects set project_tier = 'essentials' where id = P2;
  perform set_config('request.jwt.claims', '{"app_metadata":{"role":"admin"}}', false);
  perform pg_temp.as_user(H);
  execute 'set local role authenticated';
  perform pg_temp.ok(public.refund_tier_difference(P2) = 99 * 4, 'tier correction refunds 4 per bid across 99 repeat bids');
  perform pg_temp.ok(public.refund_tier_difference(P2) = 0, 'refund is idempotent');
  execute 'reset role';
  perform pg_temp.ok((select bid_credits from public.profiles where id = D1) = 3 + 396, 'designer balance after refund');
end $$;
