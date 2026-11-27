create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  project_name text not null,
  platform text not null,
  task_type text,
  language text,
  country text,
  country_codes text[] not null default '{}',
  pay text,
  status text not null default 'open',
  indonesia_status text not null default 'unknown',
  work_mode text,
  raw_location text,
  source_url text not null unique,
  last_seen timestamptz default now(),
  created_at timestamptz default now()
);

alter table public.projects enable row level security;

drop policy if exists "public read" on public.projects;
create policy "public read" on public.projects
  for select using (true);

create index if not exists projects_country_codes_idx
  on public.projects using gin (country_codes);

create index if not exists projects_indonesia_status_idx
  on public.projects (indonesia_status, status);

create index if not exists projects_status_last_seen_idx
  on public.projects (status, last_seen desc, id);

create index if not exists projects_platform_status_idx
  on public.projects (platform, status);

create index if not exists projects_created_at_idx
  on public.projects (created_at desc);

-- Daftar platform aktif untuk dropdown filter di situs
create or replace view public.platform_list with (security_invoker = true) as
  select distinct platform
  from public.projects
  where status = 'open'
  order by platform;
grant select on public.platform_list to anon, authenticated;

-- Daftar kode negara aktif untuk dropdown filter di situs (tanpa full scan dari browser)
create or replace view public.available_countries with (security_invoker = true) as
  select distinct unnest(country_codes) as code
  from public.projects
  where status = 'open'
  order by code;
grant select on public.available_countries to anon, authenticated;
