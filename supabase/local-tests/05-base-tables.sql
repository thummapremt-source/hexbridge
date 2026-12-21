-- LOCAL TEST ONLY. Base tables not created by the repo's SQL files.
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  homeowner_id uuid references public.profiles(id),
  title text, description text, project_type text, location text,
  status text not null default 'open', project_tier text default 'essentials',
  created_at timestamptz default now()
);
create table if not exists public.bids (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  designer_id uuid references public.profiles(id),
  bid_amount integer, timeline_days integer, message text,
  status text not null default 'pending', razorpay_payment_id text,
  created_at timestamptz default now()
);
alter table public.profiles add column if not exists company_name text;
alter table public.profiles add column if not exists updated_at timestamptz default now();
alter table public.profiles add column if not exists bid_credits integer default 0;
create table if not exists public.admin_settings (key text primary key, value text);
