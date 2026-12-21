-- HexBridge Phase 6: messaging access rules (urgent fix).
-- DRAFT — DO NOT APPLY LIVE WITHOUT PREM'S EXPLICIT APPROVAL.
-- Prepared 21 Dec 2026.
--
-- Problem (reported live): public.messages has row-level security on but
-- NO policies, so every read and send is denied. Production shows the
-- conversation list without messages, "Unable to load this conversation",
-- and sends fail with Reference: message_send/not_allowed.
--
-- What this does, in one transaction:
--   1. Preflight: messages table and columns exist.
--   2. message_pair_allowed(project, sender, receiver): SECURITY DEFINER
--      helper, true only when the project has an ACCEPTED bid and the two
--      people are exactly its homeowner and that bid's designer (either
--      direction). It reads projects/bids without re-entering their RLS,
--      so the result does not depend on other tables' policies.
--   3. Removes ANY existing policy on public.messages (by name lookup),
--      then creates exactly three:
--        select: you are the sender or receiver AND the pair is the
--                project's homeowner + accepted designer.
--        insert: sender_id = auth.uid(), receiver is the other accepted
--                participant, text 1-2000 characters.
--        update: receiver only (to mark as read), same pair rule.
--      No delete policy: messages cannot be deleted by users.
--      Pending/rejected designers, other users and admins (as ordinary
--      users) get nothing.
--   4. protect_message_update trigger (re-created): only is_read may
--      change; text, people, project and time are frozen.
--   5. Table privileges: anon none; authenticated select + insert +
--      update(is_read) only. service_role is not touched.
--
-- Not changed: projects, bids, profiles, accept_bid, credits, pricing,
-- conversation names function, phone reveal.
--
-- Before applying (read-only diagnostics, Supabase SQL editor):
--   select policyname, cmd, roles, qual, with_check from pg_policies
--     where schemaname = 'public' and tablename = 'messages';
--   select relrowsecurity, relforcerowsecurity from pg_class
--     where oid = 'public.messages'::regclass;
--   select grantee, privilege_type from information_schema.role_table_grants
--     where table_schema = 'public' and table_name = 'messages' order by 1, 2;
--
-- Rollback: drop the three policies and function message_pair_allowed,
-- then re-run section 6 of supabase/security-phase1-fixes.sql.

begin;

do $$
declare
  v_missing text[] := '{}';
  v_col text;
begin
  if to_regclass('public.messages') is null then
    raise exception 'Phase 6: public.messages missing.';
  end if;
  if to_regclass('public.bids') is null or to_regclass('public.projects') is null then
    raise exception 'Phase 6: public.bids or public.projects missing.';
  end if;
  foreach v_col in array array['id', 'project_id', 'sender_id', 'receiver_id', 'message', 'is_read', 'created_at']
  loop
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'messages' and column_name = v_col
    ) then
      v_missing := v_missing || v_col;
    end if;
  end loop;
  if array_length(v_missing, 1) > 0 then
    raise exception 'Phase 6: messages columns missing: %', array_to_string(v_missing, ', ');
  end if;
end $$;

-- 2. Pair rule.
create or replace function public.message_pair_allowed(
  p_project_id uuid, p_sender uuid, p_receiver uuid
)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_sender is not null
    and p_receiver is not null
    and p_sender <> p_receiver
    and exists (
      select 1
      from public.bids b
      join public.projects pr on pr.id = b.project_id
      where b.project_id = p_project_id
        and b.status = 'accepted'
        and (
          (pr.homeowner_id = p_sender and b.designer_id = p_receiver)
          or (b.designer_id = p_sender and pr.homeowner_id = p_receiver)
        )
    )
$$;
revoke all on function public.message_pair_allowed(uuid, uuid, uuid) from public, anon;
grant execute on function public.message_pair_allowed(uuid, uuid, uuid) to authenticated;

-- 3. Policies: drop whatever exists, then create exactly three.
alter table public.messages enable row level security;

do $$
declare pol record;
begin
  for pol in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'messages'
  loop
    execute format('drop policy if exists %I on public.messages', pol.policyname);
  end loop;
end $$;

create policy "Messages: participant select" on public.messages
  for select to authenticated
  using (
    (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()))
    and public.message_pair_allowed(project_id, sender_id, receiver_id)
  );

create policy "Messages: accepted-bid insert" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and length(trim(message)) between 1 and 2000
    and public.message_pair_allowed(project_id, sender_id, receiver_id)
  );

create policy "Messages: receiver read update" on public.messages
  for update to authenticated
  using (
    receiver_id = (select auth.uid())
    and public.message_pair_allowed(project_id, sender_id, receiver_id)
  )
  with check (
    receiver_id = (select auth.uid())
    and public.message_pair_allowed(project_id, sender_id, receiver_id)
  );

-- 4. Only is_read may change on an existing message.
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

-- 5. Table privileges (RLS still decides which rows).
revoke all on public.messages from anon;
revoke all on public.messages from authenticated;
grant select, insert on public.messages to authenticated;
grant update (is_read) on public.messages to authenticated;

notify pgrst, 'reload schema';
commit;

-- After applying (test accounts only):
--   pg_policies for public.messages -> exactly the 3 policies above.
--   Homeowner and accepted designer: open the conversation, send both ways.
--   Pending or rejected designer: send -> Reference: message_send/not_allowed.
