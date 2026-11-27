-- Status lamaran per akun (tersinkron antar perangkat)
create table if not exists public.user_marks (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  mark text not null check (mark in ('applied', 'process')),
  updated_at timestamptz not null default now(),
  primary key (user_id, project_id)
);

alter table public.user_marks enable row level security;

drop policy if exists "own marks" on public.user_marks;
create policy "own marks" on public.user_marks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists user_marks_project_id_idx
  on public.user_marks (project_id);

grant select, insert, update, delete on public.user_marks to authenticated;
