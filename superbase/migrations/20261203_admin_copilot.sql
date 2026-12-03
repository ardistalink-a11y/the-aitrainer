-- Admin Co-Pilot Dashboard tables (strictly service_role only via RLS enabled with zero anon policies)

create table if not exists public.admin_approvals (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('referral', 'news', 'breaking')),
  title text not null,
  summary text,
  posts jsonb not null default '[]'::jsonb,
  resume_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'executed', 'expired')),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.admin_approvals enable row level security;

create index if not exists admin_approvals_status_created_idx
  on public.admin_approvals (status, created_at desc);

create table if not exists public.admin_commands (
  id uuid primary key default gen_random_uuid(),
  command text not null check (command in ('run_referral', 'run_news', 'run_breaking', 'run_briefing', 'resume_approval')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'failed')),
  result text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table public.admin_commands enable row level security;

create index if not exists admin_commands_status_created_idx
  on public.admin_commands (status, created_at asc);

create table if not exists public.admin_heartbeat (
  id text primary key,
  last_seen_at timestamptz not null default now(),
  meta jsonb not null default '{}'::jsonb
);

alter table public.admin_heartbeat enable row level security;

create table if not exists public.admin_chat_messages (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_chat_messages enable row level security;

create index if not exists admin_chat_messages_created_idx
  on public.admin_chat_messages (created_at desc);
