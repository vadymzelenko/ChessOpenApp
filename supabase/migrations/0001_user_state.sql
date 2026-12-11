-- Chess Open: one row per user with their progress and settings (cross-device sync).
-- Run once in the Supabase dashboard: SQL Editor → paste → Run.

create table if not exists public.user_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  progress jsonb not null default '{}'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_state enable row level security;

-- Each signed-in user can read and write only their own row.
drop policy if exists "user_state: read own" on public.user_state;
create policy "user_state: read own" on public.user_state
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "user_state: insert own" on public.user_state;
create policy "user_state: insert own" on public.user_state
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "user_state: update own" on public.user_state;
create policy "user_state: update own" on public.user_state
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "user_state: delete own" on public.user_state;
create policy "user_state: delete own" on public.user_state
  for delete to authenticated using ((select auth.uid()) = user_id);
