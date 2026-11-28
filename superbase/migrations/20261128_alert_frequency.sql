-- Tambah kolom frequency (daily / weekly) pada tabel email_alerts
alter table public.email_alerts
  add column if not exists frequency text not null default 'daily'
  check (frequency in ('daily', 'weekly'));
