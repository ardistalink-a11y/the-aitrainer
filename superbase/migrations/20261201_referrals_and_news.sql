-- Migration: Referral link replacement on projects + n8n polished news_posts table + public media bucket

-- 1. Referral link columns on projects (populated automatically from Google Sheets via n8n)
alter table public.projects
  add column if not exists referral_url text,
  add column if not exists is_referral boolean not null default false,
  add column if not exists referral_notes text;

create index if not exists projects_is_referral_idx
  on public.projects (is_referral) where is_referral = true;

-- 2. Original polished AI News & Facts/Plot Twists published by n8n to EvaloraHub News tab
create table if not exists public.news_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text,
  content text,
  tag text not null default 'AI Training',
  source_name text not null default 'EvaloraHub Editorial',
  source_url text,
  image_url text,
  video_url text,
  is_breaking boolean not null default false,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.news_posts enable row level security;

drop policy if exists "public read published news" on public.news_posts;
create policy "public read published news" on public.news_posts
  for select using (status = 'published');

grant select on public.news_posts to anon, authenticated;

create index if not exists news_posts_published_idx
  on public.news_posts (status, published_at desc);

-- 3. Public storage bucket for n8n generated cover images & Reels thumbnails
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;

drop policy if exists "public read media" on storage.objects;
create policy "public read media" on storage.objects
  for select using (bucket_id = 'media');
