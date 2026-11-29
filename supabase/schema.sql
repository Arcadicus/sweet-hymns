-- Sweet Hymns: per-user data (Phase 1)
-- Paste this whole file into Supabase → SQL Editor → "New query" → Run.
-- Safe to run more than once.

-- One row per signed-in user: their favorite hymns, saved backgrounds and settings.
create table if not exists public.user_data (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  favorites   jsonb not null default '[]'::jsonb,   -- hymn ids, e.g. ["amazing-grace"]
  saved_bgs   jsonb not null default '[]'::jsonb,   -- Unsplash photo ids
  settings    jsonb not null default '{}'::jsonb,   -- theme, notes size, background on/off…
  updated_at  timestamptz not null default now()
);

-- Row Level Security: the website's public key can ONLY touch the signed-in
-- user's own row. Without these rules, anyone could read everyone's data.
alter table public.user_data enable row level security;

drop policy if exists "read own data"   on public.user_data;
drop policy if exists "insert own data" on public.user_data;
drop policy if exists "update own data" on public.user_data;
drop policy if exists "delete own data" on public.user_data;

create policy "read own data"   on public.user_data for select using (auth.uid() = user_id);
create policy "insert own data" on public.user_data for insert with check (auth.uid() = user_id);
create policy "update own data" on public.user_data for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own data" on public.user_data for delete using (auth.uid() = user_id);

-- Table permissions, stated explicitly so this works whatever the project's
-- "Grant API access to new tables automatically" setting is:
-- signed-in users may use the table (rows still limited by the rules above);
-- visitors who aren't signed in get nothing.
grant select, insert, update, delete on table public.user_data to authenticated;
revoke all on table public.user_data from anon;
