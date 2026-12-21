-- HexBridge Phase 5: homeowner names on open projects for designers only.
-- DRAFT — DO NOT APPLY LIVE WITHOUT PREM'S EXPLICIT APPROVAL.
-- Prepared 21 Dec 2026.
--
-- Why: public.get_open_project_homeowners() (security-phase1-fixes.sql)
-- returns the names of every homeowner with an open project to ANY
-- signed-in user, including other homeowners. The Privacy Policy draft
-- (PR #17) says only designers see the homeowner's name on open projects.
--
-- What this changes: the same function (same name, no arguments, same
-- result columns id + full_name) now returns rows only when the caller's
-- own profile has role 'designer' (any verification status, matching the
-- "Projects: scoped select" rule that lets designers browse open projects)
-- or the caller is a HexBridge admin. Anyone else gets an empty result,
-- not an error, so no page breaks. Signed-out callers still get
-- 'Please sign in.' (anon has no execute grant anyway).
--
-- Callers: app/dashboard/browse/page.js and app/dashboard/bid/page.js
-- (designer pages; both already handle an empty result). No app change.
--
-- Not changed: projects, profiles or any RLS policy; phone numbers;
-- emails; pricing; credits.
--
-- Rollback: re-run the get_open_project_homeowners block (function,
-- revoke, grant) from supabase/security-phase1-fixes.sql.

begin;

do $$
begin
  if to_regprocedure('public.get_open_project_homeowners()') is null then
    raise exception 'Phase 5: get_open_project_homeowners() missing. Apply security-phase1-fixes.sql first.';
  end if;
  if to_regprocedure('public.is_hexbridge_admin()') is null then
    raise exception 'Phase 5: is_hexbridge_admin() missing. Apply security-phase1-fixes.sql first.';
  end if;
end $$;

create or replace function public.get_open_project_homeowners()
returns table (id uuid, full_name text)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Please sign in.'; end if;
  if not (
    public.is_hexbridge_admin()
    or exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'designer'
    )
  ) then
    return;
  end if;
  return query
  select distinct p.id, p.full_name
  from public.projects pr
  join public.profiles p on p.id = pr.homeowner_id
  where pr.status = 'open';
end;
$$;
revoke all on function public.get_open_project_homeowners() from public, anon;
grant execute on function public.get_open_project_homeowners() to authenticated;

notify pgrst, 'reload schema';
commit;

-- Verification after applying (test accounts only):
--   as a designer:  select count(*) from public.get_open_project_homeowners();  -> > 0 when open projects exist
--   as a homeowner: select count(*) from public.get_open_project_homeowners();  -> 0
