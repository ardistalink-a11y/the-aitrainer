# The AITrainer (digestai.job)

Direktori proyek AI training dari berbagai platform. Data diambil harian lewat GitHub Actions ke Supabase, tampilan Next.js, hosting Vercel, dan notifikasi email harian via Resend.

## Menjalankan Lokal

1. Di Supabase > SQL Editor, jalankan:
   - `superbase/schema.sql`
   - `superbase/user_marks.sql`
   - Untuk database yang sudah ada, jalankan migrasi di `superbase/migrations/` (termasuk `20261127_email_alerts_and_filters.sql`).
2. Salin `.env.example` menjadi `.env.local`, isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` dari Supabase (Project Settings > API).
3. `npm install` lalu `npm run dev`, buka http://localhost:3000.

## Setup Login Google (Supabase Auth)

1. Buka [Google Cloud Console > APIs & Services > Credentials](https://console.cloud.google.com/apis/credentials), buat **OAuth 2.0 Client ID** tipe **Web application**.
2. Isi **Authorized JavaScript origins**:
   - URL produksi situs (mis. `https://theaitrainer.vercel.app`)
   - `http://localhost:3000` (untuk pengembangan lokal)
3. Isi **Authorized redirect URIs** dengan callback URL Supabase:
   - `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
4. Di Supabase Dashboard > **Authentication > Providers > Google**, aktifkan Google dan masukkan **Client ID** & **Client Secret**.
5. Di Supabase Dashboard > **Authentication > URL Configuration**, pastikan **Site URL** dan **Redirect URLs** mencantumkan URL situs produksi (`https://...`) dan `http://localhost:3000`.

## Setup Notifikasi Email Proyek Baru (Resend)

1. Buat akun gratis di [Resend](https://resend.com) dan buat API key.
2. Di GitHub Repo > **Settings > Secrets and variables > Actions**, tambahkan:
   - `RESEND_API_KEY`: API key Resend
   - `EMAIL_FROM` *(opsional)*: mis. `The AITrainer <alerts@domainkamu.com>` (default: `The AITrainer <onboarding@resend.dev>`)
   - `SITE_URL` *(opsional)*: URL situs produksi (default: `https://theaitrainer.vercel.app`)
3. User yang login bisa mengaktifkan **Email alerts** langsung dari situs dan memilih filter negara, role, atau platform.

## Deploy

Push ke GitHub, import repo di Vercel, isi environment variable yang sama (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`), lalu klik Deploy.

## Catatan

- Jangan pernah memakai `service_role` / secret key di situs Next.js. Key itu hanya untuk scraper di GitHub Actions.
- Resolusi kota menggunakan basis data `@tansuasici/country-state-city`; data geografisnya berasal dari [Countries States Cities Database](https://github.com/dr5hn/countries-states-cities-database) dan berlisensi ODbL.
