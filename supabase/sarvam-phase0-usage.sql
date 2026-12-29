-- =====================================================================
-- Sarvam Phase 0: durable usage ledger, daily caps and idempotency.
--
-- STATUS: WRITTEN FOR REVIEW. NOT APPLIED. Do not run this on the live
-- Supabase project without Prem's explicit approval. Phase 0 runs in mock
-- mode with an in-memory store (lib/sarvam/usage.js); the real provider
-- refuses to run until a durable store backed by this file exists.
--
-- Design:
--   * One row per billable job (voice, translation, listen, document).
--   * No transcript, message text, audio or phone number is ever stored:
--     ids, counts, money, timing and status only.
--   * No service key: the server calls these functions AS THE SIGNED-IN
--     USER. They are SECURITY DEFINER, use auth.uid() only, and lock per
--     user + api so the daily cap cannot be raced.
--   * The cost estimate is computed here from fixed rates (Sarvam
--     pay-as-you-go, checked 29 Dec 2026, excluding GST), never taken
--     from the caller.
--   * Idempotency: one key per user action. The same key never runs a
--     second job; it returns the first job's state (no stored content).
--     A new action uses a new key and counts against the cap again.
--   * Caps reset at midnight India time. Caps must match
--     lib/sarvam/config.js DAILY_CAPS (scripts/check-sarvam.mjs checks).
-- Safe to apply twice.
-- =====================================================================

create table if not exists public.sarvam_usage (
  request_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  api text not null check (api in ('stt', 'translate', 'tts', 'document')),
  model text not null check (char_length(model) between 1 and 40),
  provider text not null check (provider in ('mock', 'real')),
  units numeric(12, 2) not null check (units >= 0),
  unit_type text not null check (unit_type in ('seconds', 'characters', 'pages')),
  estimated_rs_excl_gst numeric(12, 4) not null default 0 check (estimated_rs_excl_gst >= 0),
  project_id uuid references public.projects(id) on delete set null,
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  status text not null default 'started'
    check (status in ('started', 'ok', 'provider_timeout', 'provider_failed', 'provider_disabled')),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9-]{16,64}$'),
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  day_ist date not null default ((now() at time zone 'Asia/Kolkata')::date),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (user_id, api, idempotency_key)
);

create index if not exists sarvam_usage_user_day_idx
  on public.sarvam_usage (user_id, api, day_ist);

alter table public.sarvam_usage enable row level security;

-- Users can read their own usage rows. Nobody writes directly.
revoke all on public.sarvam_usage from anon, authenticated;
grant select on public.sarvam_usage to authenticated;
drop policy if exists "Sarvam usage: own select" on public.sarvam_usage;
create policy "Sarvam usage: own select" on public.sarvam_usage
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.sarvam_daily_cap(p_api text)
returns integer language sql immutable as $$
  select case p_api when 'stt' then 5 when 'translate' then 20 when 'tts' then 10 when 'document' then 5 else 0 end
$$;

create or replace function public.sarvam_begin_job(
  p_api text,
  p_idempotency_key text,
  p_fingerprint text,
  p_model text,
  p_provider text,
  p_units numeric,
  p_unit_type text,
  p_project_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'Asia/Kolkata')::date;
  v_job public.sarvam_usage%rowtype;
  v_used integer;
  v_cap integer := public.sarvam_daily_cap(p_api);
  v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in required.' using errcode = '42501'; end if;
  if p_api = 'stt' and p_units > 180 then raise exception 'Recording too long.' using errcode = '22023'; end if;

  -- Serialise this user's jobs for this api so the cap cannot be raced.
  perform pg_advisory_xact_lock(hashtext('sarvam:' || v_uid::text || ':' || coalesce(p_api, '')));

  select * into v_job from public.sarvam_usage
   where user_id = v_uid and api = p_api and idempotency_key = p_idempotency_key;
  if found then
    if v_job.fingerprint <> p_fingerprint then return jsonb_build_object('kind', 'key_reused'); end if;
    if v_job.status = 'started' then return jsonb_build_object('kind', 'in_flight'); end if;
    return jsonb_build_object('kind', 'already_done', 'status', v_job.status, 'request_id', v_job.request_id);
  end if;

  select count(*) into v_used from public.sarvam_usage
   where user_id = v_uid and api = p_api and day_ist = v_day;
  if v_used >= v_cap then
    return jsonb_build_object('kind', 'cap_reached', 'used', v_used, 'cap', v_cap);
  end if;

  insert into public.sarvam_usage (user_id, api, model, provider, units, unit_type, project_id, idempotency_key, fingerprint, day_ist)
  values (v_uid, p_api, p_model, p_provider, p_units, p_unit_type, p_project_id, p_idempotency_key, p_fingerprint, v_day)
  returning request_id into v_id;
  return jsonb_build_object('kind', 'started', 'request_id', v_id, 'used', v_used + 1, 'cap', v_cap);
end $$;

create or replace function public.sarvam_finish_job(p_request_id uuid, p_status text, p_latency_ms integer)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in required.' using errcode = '42501'; end if;
  if p_status not in ('ok', 'provider_timeout', 'provider_failed', 'provider_disabled') then
    raise exception 'Unknown status.' using errcode = '22023';
  end if;
  update public.sarvam_usage
     set status = p_status,
         latency_ms = greatest(coalesce(p_latency_ms, 0), 0),
         finished_at = now(),
         -- Rs, excluding GST. Fixed rates; never from the caller.
         estimated_rs_excl_gst = case
           when p_status = 'provider_disabled' then 0
           when api = 'stt' then round(units / 60.0 * 0.49, 4)
           when api in ('translate', 'tts') then round(units / 1000.0 * 2.00, 4)
           else 0 end
   where request_id = p_request_id and user_id = v_uid and status = 'started';
  if not found then raise exception 'Job not found.' using errcode = 'P0002'; end if;
end $$;

revoke all on function public.sarvam_begin_job(text, text, text, text, text, numeric, text, uuid) from public, anon;
revoke all on function public.sarvam_finish_job(uuid, text, integer) from public, anon;
grant execute on function public.sarvam_begin_job(text, text, text, text, text, numeric, text, uuid) to authenticated;
grant execute on function public.sarvam_finish_job(uuid, text, integer) to authenticated;
