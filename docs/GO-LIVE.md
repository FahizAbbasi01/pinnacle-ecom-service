# Go-live checklist – Pinnacle Office Portal

Tick each line before real staff and customer data goes in.

## 1. Accounts and keys (owner)
- [ ] Supabase project created (Singapore or Mumbai region). Run `supabase/schema.sql` in the SQL editor – run it again after every update; it is safe to repeat.
- [ ] Cloudflare R2 bucket `pinnacle-backups` created (free up to 10 GB). API token with *Object Read & Write* on that bucket only.
- [ ] In Vercel → Settings → Environment Variables (Production), add:
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
  `SESSION_SECRET` (random 32+ chars), `CRON_SECRET` (random 32+ chars),
  `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.
  Do **not** set `ALLOW_SAMPLE_RESET` on the live portal.
- [ ] Redeploy. Open `/api/health` – it should say Supabase is connected.
- [ ] Never paste keys in chat, WhatsApp or email.

## 2. Security (developer – must be done before real data)
- [ ] Server only sends each person the records they are allowed to see (today `/api/state` returns whole modules).
- [ ] Server checks permissions on every save, not only the screen.
- [ ] Files can be downloaded only by people allowed to see that record.
- [ ] Lock an account for 15 minutes after 5 wrong passwords; sessions expire after 12 hours.
- [ ] Remove the demo sign-in box; everyone must change the first password `pinnacle@123`.

## 3. Company setup (Super Admin)
- [ ] Settings → Billing: company name, NTN, address, real bank accounts (2–3), tax, terms & conditions, discount limits.
- [ ] Services: real price list with payment terms and bank per service.
- [ ] Office Policy: timings, late rules, leave quota, holidays, payroll day (10th), retention 15 %.
- [ ] Import Data: upload employees CSV, then clients CSV.
- [ ] Roles & Access: give each person the right profile; set supervisors.
- [ ] Delete or archive the sample employees/clients if any were left.

## 4. Backups (Super Admin)
- [ ] Settings → Backups → **Back up now**. All three checks must be green.
- [ ] Next morning: the 2 AM backup shows in the history.
- [ ] Once a month: download one backup and keep it offline (USB / Google Drive).
- [ ] Every 3 months: developer restores a backup to a test project to prove it works.

## 5. Training (one day)
- [ ] Each department opens **Help & Training** and goes through its guides.
- [ ] Every employee signs in, changes their password, checks in, and sends one test request.
- [ ] Sales makes one test quotation → invoice; Accounts records a payment; Super Admin cancels it.
- [ ] Payroll: run one month side-by-side with the old method and compare.

## 6. Launch day
- [ ] Announce the link (vercel.app) on the notice board and WhatsApp group.
- [ ] Super Admin watches the Audit Log for the first week.
- [ ] Old registers / Excel stay read-only for one month as a fallback.

## Retention (what is kept, and for how long)
| What | Where | Kept |
|---|---|---|
| Live data | Supabase | Always (invoices never deleted; ex-staff marked In-Active) |
| Daily backup | Cloudflare R2 `daily/` | 90 days |
| Monthly backup (1st of month) | Cloudflare R2 `monthly/` | 7 years |
| Uploaded files | Cloudflare R2 `files/` | Always |
| Audit log | Supabase + every backup | Always, cannot be edited |

Worst case if the database is lost: up to one day of entries (since the last 2 AM backup).
