# Hosting on Vercel + Free Supabase

This portal automatically runs in **browser sample mode** locally when Supabase environment variables are absent, and automatically switches to **Supabase PostgreSQL + private Storage + server-side sessions** when deployed with Supabase credentials.

## 1. Set Up Free Supabase
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste the contents of `supabase/schema.sql`, and run it.
   - Creates `public.portal_state` (JSONB persistence for all modules)
   - Creates `public.portal_audit_logs` (login and state audit trail)
   - Enables Row Level Security (only server-side API routes access it)
   - Creates private Storage bucket `portal-files` (for employee docs, attachments, and proof)
3. Go to **Project Settings → API** and copy:
   - `Project URL` (`NEXT_PUBLIC_SUPABASE_URL`)
   - `anon public` key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - `service_role secret` key (`SUPABASE_SERVICE_ROLE_KEY`)

## 2. Deploy to Vercel
1. Push this repository to GitHub and import it in [vercel.com](https://vercel.com).
2. In **Project Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `SESSION_SECRET` (any random 32+ character string for HTTP-only session cookies)
   - `CRON_SECRET` (optional, protects the monthly `/api/cron/payroll` job)
3. Deploy. Vercel automatically reads `vercel.json` and runs `/api/cron/payroll` on the **10th of every month**.

## 3. First Sign-In & Passwords
- On first sign-in against a fresh Supabase database, the starter accounts (`PES-001` Super Admin, `PES-002` Admin, etc.) are seeded automatically with `scrypt`-hashed passwords (default initial password: `pinnacle@123`).
- Immediately sign in as `PES-001` and update user passwords in **Settings → Roles & Access**.
