-- Migration: email_alerts table, fast filter views, performance indexes, and RLS hardening

-- 1. Email alerts subscription table (per logged-in user)
create table if not exists public.email_alerts (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  email text not null,
  enabled boolean not null default true,
  country_code text not null default 'all',
  role text not null default '',
  platform text not null default '',
  last_notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.email_alerts enable row level security;

drop policy if exists "own email alerts select" on public.email_alerts;
create policy "own email alerts select" on public.email_alerts
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "own email alerts insert" on public.email_alerts;
create policy "own email alerts insert" on public.email_alerts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "own email alerts update" on public.email_alerts;
create policy "own email alerts update" on public.email_alerts
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "own email alerts delete" on public.email_alerts;
create policy "own email alerts delete" on public.email_alerts
  for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.email_alerts to authenticated;

create index if not exists email_alerts_enabled_idx
  on public.email_alerts (enabled) where enabled = true;

-- 2. Optimize user_marks RLS and foreign key index
drop policy if exists "own marks" on public.user_marks;
create policy "own marks" on public.user_marks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists user_marks_project_id_idx
  on public.user_marks (project_id);

-- 3. Performance indexes on projects
create index if not exists projects_status_last_seen_idx
  on public.projects (status, last_seen desc, id);

create index if not exists projects_platform_status_idx
  on public.projects (platform, status);

create index if not exists projects_created_at_idx
  on public.projects (created_at desc);

-- 4. Fast filter views (security_invoker = true so RLS is respected)
create or replace view public.platform_list with (security_invoker = true) as
  select distinct platform
  from public.projects
  where status = 'open'
  order by platform;
grant select on public.platform_list to anon, authenticated;

create or replace view public.available_countries with (security_invoker = true) as
  select distinct unnest(country_codes) as code
  from public.projects
  where status = 'open'
  order by code;
grant select on public.available_countries to anon, authenticated;
