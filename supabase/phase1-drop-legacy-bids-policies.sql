-- HexBridge Security Phase 1 follow-up: drop three legacy policies on
-- public.bids that were created by hand in Supabase and survived
-- security-phase1-fixes.sql (which drops policies only by name).
-- Prepared 21 Dec 2026. DO NOT APPLY WITHOUT PREM'S EXPLICIT APPROVAL.
--
-- Why: permissive policies are OR-ed, so a legacy policy can only widen
-- access. These three duplicate what the migration's own policies already
-- grant ("Bids: scoped select", "Bids: homeowner decision update"):
--   Designers can view their bids                       (select)
--   Homeowners can view bids on their projects           (select)
--   Homeowners can update bid status on their projects   (update)
-- Their definitions were verified from export R1 as: designer_id =
-- auth.uid() for the designer select, and an EXISTS check that the caller
-- owns the bid's project for the homeowner select and update.
--
-- Safe to run once; re-runnable (dropping an absent policy is a no-op).
-- One transaction; it fails closed and changes nothing if any assertion
-- fails. Run the whole file as is; do not edit or split it.
--
-- Rollback (only if something unexpected breaks; run separately). Re-create
-- from the saved R1 export text if it differs from this summary, including
-- its exact roles:
--   create policy "Designers can view their bids" on public.bids
--     for select to authenticated using (designer_id = auth.uid());
--   create policy "Homeowners can view bids on their projects" on public.bids
--     for select to authenticated using (exists (
--       select 1 from public.projects
--       where projects.id = bids.project_id and projects.homeowner_id = auth.uid()));
--   create policy "Homeowners can update bid status on their projects" on public.bids
--     for update to authenticated
--     using (exists (select 1 from public.projects
--       where projects.id = bids.project_id and projects.homeowner_id = auth.uid()))
--     with check (exists (select 1 from public.projects
--       where projects.id = bids.project_id and projects.homeowner_id = auth.uid()));
-- Restoring them only re-adds access the new policies already give.

begin;

-- Preflight: the replacement policies must already exist, and any legacy
-- policy found must be the command type expected (so a different policy
-- that happens to share a name is never dropped).
do $$
declare
  v_found text;
begin
  if (select count(*) from pg_policies
      where schemaname = 'public' and tablename = 'bids'
        and policyname in ('Bids: scoped select', 'Bids: homeowner decision update')) <> 2 then
    raise exception 'Legacy bids policy cleanup: replacement policies "Bids: scoped select" and "Bids: homeowner decision update" are not both present. Apply security-phase1-fixes.sql first.';
  end if;

  select string_agg(policyname || ' (' || cmd || ')', ', ') into v_found
  from pg_policies
  where schemaname = 'public' and tablename = 'bids'
    and (   (policyname = 'Designers can view their bids' and cmd <> 'SELECT')
         or (policyname = 'Homeowners can view bids on their projects' and cmd <> 'SELECT')
         or (policyname = 'Homeowners can update bid status on their projects' and cmd <> 'UPDATE'));
  if v_found is not null then
    raise exception 'Legacy bids policy cleanup: unexpected command type on %. Review before dropping.', v_found;
  end if;
end $$;

drop policy if exists "Designers can view their bids" on public.bids;
drop policy if exists "Homeowners can view bids on their projects" on public.bids;
drop policy if exists "Homeowners can update bid status on their projects" on public.bids;

-- Postcondition: exactly the two intended policies remain and RLS is on.
do $$
declare
  v_remaining text;
begin
  select string_agg(policyname, ', ' order by policyname) into v_remaining
  from pg_policies where schemaname = 'public' and tablename = 'bids';
  if v_remaining is distinct from 'Bids: homeowner decision update, Bids: scoped select' then
    raise exception 'Legacy bids policy cleanup: unexpected policies remain on public.bids: %', coalesce(v_remaining, '(none)');
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.bids'::regclass) then
    raise exception 'Legacy bids policy cleanup: row level security is not enabled on public.bids.';
  end if;
end $$;

commit;

-- Verification after applying (read-only):
-- select policyname, cmd, roles from pg_policies
--   where schemaname = 'public' and tablename = 'bids' order by policyname;
--   -> exactly "Bids: homeowner decision update" (UPDATE) and
--      "Bids: scoped select" (SELECT).
-- As a designer with no bid on a project: select from bids -> only own rows.
-- As an unrelated homeowner: update bids set status='rejected' on someone
--   else's pending bid -> 0 rows updated.
