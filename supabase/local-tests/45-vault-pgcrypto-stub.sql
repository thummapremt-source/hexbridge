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

-- Same signatures as hosted Supabase Vault (secret is stored as given here).
create or replace function vault.create_secret(new_secret text, new_name text default null, new_description text default '', new_key_id uuid default null)
returns uuid language plpgsql security definer as $$
declare v_id uuid; begin
  insert into vault.secrets(name, secret) values (new_name, new_secret) returning id into v_id; return v_id; end $$;
create or replace function vault.update_secret(secret_id uuid, new_secret text default null, new_name text default null, new_description text default null, new_key_id uuid default null)
returns void language plpgsql security definer as $$
begin update vault.secrets set secret = coalesce(new_secret, secret), name = coalesce(new_name, name) where id = secret_id; end $$;
revoke all on function vault.create_secret(text, text, text, uuid) from public, anon, authenticated;
revoke all on function vault.update_secret(uuid, text, text, text, uuid) from public, anon, authenticated;
