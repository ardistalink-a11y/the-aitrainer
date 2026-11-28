# EvaloraHub — Learn · Explore · Grow

Direktori global proyek AI evaluation, RLHF, dan data training dari 16+ platform. Data diambil harian lewat GitHub Actions ke Supabase (dengan hybrid AI enrichment via Gemini Flash), tampilan Next.js dark mode, hosting Vercel, dan notifikasi email via Resend.

## Menjalankan Lokal

1. Di Supabase > SQL Editor, jalankan:
   - `superbase/schema.sql`
   - `superbase/user_marks.sql`
   - Migrasi di `superbase/migrations/` (`20261127_email_alerts_and_filters.sql` dan `20261128_alert_frequency.sql`).
2. Salin `.env.example` menjadi `.env.local`, isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. `npm install` lalu `npm run dev`, buka http://localhost:3000.

## GitHub Actions Secrets (Scraper, AI Enrich, & Email Alerts)

Di GitHub Repo > **Settings > Secrets and variables > Actions**, tambahkan:
- `SUPABASE_URL` & `SUPABASE_SECRET_KEY` *(wajib)*
- `GEMINI_API_KEY` *(opsional, sangat disarankan — untuk klasifikasi lokasi & bahasa ambigu menggunakan Gemini Flash; hanya disimpan di GitHub Secrets, tidak pernah masuk ke repo/frontend)*
- `RESEND_API_KEY` *(wajib untuk notifikasi email)*
- `EMAIL_FROM` *(mis. `EvaloraHub <alerts@domainkamu.com>`)*
- `SITE_URL` *(URL produksi Vercel / domain custom)*

## Catatan

- Jangan pernah memakai `service_role` atau `GEMINI_API_KEY` di situs Next.js. Semua key rahasia hanya berjalan di GitHub Actions.
- Resolusi kota menggunakan `@tansuasici/country-state-city` (ODbL) dikombinasikan dengan override distrik & AI disambiguation.
