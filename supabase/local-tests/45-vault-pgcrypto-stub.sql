-- LOCAL TEST ONLY. Stand-ins for Supabase Vault and the "extensions"
-- schema (pgcrypto), which hosted Supabase already provides.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
-- As on hosted Supabase: API roles may use the extensions schema.
grant usage on schema extensions to anon, authenticated;
create schema if not exists vault;
create table if not exists vault.secrets (
  id uuid primary key default gen_random_uuid(),
  name text unique,
  secret text not null,
  created_at timestamptz not null default now()
);
create or replace view vault.decrypted_secrets as
  select id, name, secret as decrypted_secret, created_at from vault.secrets;
revoke all on schema vault from public, anon, authenticated;
revoke all on all tables in schema vault from public, anon, authenticated;
