-- HexBridge Security Phase 1: READ-ONLY queries to run in the Supabase SQL
-- editor BEFORE applying supabase/security-phase1-fixes.sql. Every
-- statement is a SELECT; nothing here changes data or schema. Run each
-- block separately and keep the results (copy the grid/CSV, do not retype).

-- A. Bucket state. Expect: project-images (public) only; no floor-plans.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets order by id;

-- B. Required columns (the migration preflight fails closed if any are
--    missing). Expect 0 rows from this query = nothing missing.
with need(tbl, col) as (values
  ('profiles','id'),('profiles','role'),('profiles','full_name'),('profiles','phone'),
  ('profiles','created_at'),('profiles','updated_at'),('profiles','bid_credits'),
  ('profiles','verification_status'),('profiles','profile_completed_at'),
  ('profiles','free_credits_granted_at'),('profiles','founding_designer_until'),
  ('profiles','verification_requested_at'),('profiles','verified_at'),
  ('profiles','verification_note'),('profiles','company_name'),
  ('projects','id'),('projects','homeowner_id'),('projects','title'),
  ('projects','description'),('projects','project_type'),('projects','status'),
  ('projects','project_tier'),
  ('bids','id'),('bids','project_id'),('bids','designer_id'),('bids','bid_amount'),
  ('bids','timeline_days'),('bids','message'),('bids','status'),
  ('bids','razorpay_payment_id'),
  ('messages','project_id'),('messages','sender_id'),('messages','receiver_id'),
  ('messages','message'),('messages','created_at'),
  ('credit_transactions','designer_id'),('credit_transactions','delta'),
  ('credit_transactions','reason'),('credit_transactions','reference'),
  ('payment_orders','designer_id'),('payment_orders','user_id'),
  ('tier_reports','project_id'),('tier_reports','reporter_id'),
  ('tier_reports','status'),('tier_reports','resolved_at'))
select n.tbl, n.col as missing_column
from need n
left join information_schema.columns c
  on c.table_schema = 'public' and c.table_name = n.tbl and c.column_name = n.col
where c.column_name is null;

-- C. Tables present with row-level security flag. Expect all 7 tables;
--    admin_settings rowsecurity = false today.
select c.relname, c.relrowsecurity as rls_on
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('profiles','projects','bids','messages','payment_orders',
                    'credit_transactions','tier_reports','admin_settings')
order by 1;

-- D. credit_transactions.reference must be unique; reason CHECK must allow
--    bid_spend, free_grant, refund.
select conname, pg_get_constraintdef(oid)
from pg_constraint where conrelid = 'public.credit_transactions'::regclass;
select indexname, indexdef from pg_indexes
where schemaname = 'public' and tablename = 'credit_transactions';

-- E. Duplicate bids (would block the unique index). Expect 0 rows.
select project_id, designer_id, count(*)
from public.bids group by 1, 2 having count(*) > 1;

-- F. Admin identity. Expect role = admin for Prem's account only.
select id, email, raw_app_meta_data ->> 'role' as app_role
from auth.users where raw_app_meta_data ->> 'role' is not null;

-- G. Existing bid data the refund logic relies on. Review bids that have
--    no ledger spend row or a credits_spent mismatch (these will be skipped
--    by refund_tier_difference by design).
select b.id, b.project_id, b.designer_id, b.credits_spent,
       -coalesce(sum(t.delta), 0) as ledger_spend
from public.bids b
left join public.credit_transactions t
  on t.reference = 'bid:' || b.id::text and t.reason = 'bid_spend'
group by b.id
having b.credits_spent is distinct from -coalesce(sum(t.delta), 0);

-- H. Projects missing a floor-plan path or with an external URL (will not
--    be editable by homeowners after the trigger; informational).
select id, homeowner_id, status, floor_plan_url
from public.projects
where floor_plan_url is null or floor_plan_url ~* '^https?://';

-- I. Projects with more than one accepted bid (blocks the one-accepted-
--    bid-per-project index; the migration preflight fails on this).
--    Expect 0 rows.
select project_id, count(*) as accepted_bids
from public.bids where status = 'accepted'
group by project_id having count(*) > 1;

-- J. Accepted bids whose project is still 'open' (half-finished accepts from
--    the old three-step flow; accept_bid() repairs these when called).
--    Informational.
select b.id as bid_id, b.project_id, p.status as project_status
from public.bids b join public.projects p on p.id = b.project_id
where b.status = 'accepted' and p.status = 'open';

-- ---------------------------------------------------------------------
-- ROLLBACK EXPORTS. Run and SAVE the full output to a file BEFORE applying.
-- ---------------------------------------------------------------------

-- R1. Every current policy (public + storage), as re-creatable text.
select format(
  'create policy %I on %I.%I as %s for %s to %s%s%s;',
  policyname, schemaname, tablename, permissive, cmd,
  array_to_string(roles, ', '),
  case when qual is not null then E'\n  using (' || qual || ')' else '' end,
  case when with_check is not null then E'\n  with check (' || with_check || ')' else '' end
) as policy_sql
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;

-- R2. RLS flags per table (to restore enable/disable state).
select n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'storage') and c.relkind = 'r'
order by 1, 2;

-- R3. Current definition of every public function (re-creatable text).
select p.proname, pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f'
order by p.proname, p.oid;

-- R4. Current triggers on public tables.
select event_object_table, trigger_name, action_timing, event_manipulation,
       action_statement
from information_schema.triggers
where trigger_schema = 'public'
order by 1, 2;

-- R5. Function EXECUTE grants (to restore revoked legacy RPCs).
select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
order by 1, 2;

-- R6. Table grants for anon/authenticated (admin_settings revoke).
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
order by 1, 2, 3;

-- R7. Buckets and their settings.
select * from storage.buckets order by id;

-- ---------------------------------------------------------------------
-- ROLLBACK OF THE NEW OBJECTS (do not run unless rolling back; review first).
-- Objects added after the R1-R7 export was taken that did not exist before:
--   drop function if exists public.accept_bid(uuid, uuid);
--   drop function if exists public.get_conversation_counterparts(uuid[]);
--   drop function if exists public.refund_tier_difference(uuid);
--   drop function if exists public.is_project_homeowner(uuid);
--   drop function if exists public.has_accepted_bid_on_project(uuid);
--   drop index if exists public.bids_one_accepted_per_project;
--   drop index if exists public.bids_project_designer_unique;
-- Then re-create the exported policies (R1), functions (R3), triggers (R4)
-- and grants (R5, R6). Drop the new policies first by name or the
-- re-created ones will clash. The app code of PR #9 calls accept_bid and
-- get_conversation_counterparts, so revert the app deploy as well.
