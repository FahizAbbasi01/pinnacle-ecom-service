# Pinnacle Office – CRM & HRM

Web-based office software for **Pinnacle Ecom Services SMC Pvt. Ltd**.

Built so far:
- **Phase 1 (UI):** three dashboards (Super Admin, Admin, Employee) and a role-based sidebar
- **Phase 2 – HRM core:** employee profiles with documents, and attendance with leaves, corrections and holidays
- **Phase 3 – CRM core:** clients, leads with follow-ups, complaints & queries with SLA, visitor register, calls & chats

Other modules show a placeholder page that describes what each role will do there. Everything runs on
**sample data** saved in your browser; the database and login are connected in a later step.
Use **Sample data · Reset** at the bottom of the sidebar to start fresh.

## Run it

Requires Node.js 18.18 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Use the **Preview as** switch in the top bar to change between Super Admin,
Admin and Employee.

Production build:

```bash
npm run build
npm start
```

## What's included

| Dashboard | Shows |
|---|---|
| **Super Admin** | Invoiced / received / pending dues / expenses, 6-month revenue chart, CRM pipeline by lead source and conversion rate, SLA-breach alert, today's attendance, active projects, complaints by SLA, final approvals |
| **Admin** | Follow-ups, open tickets, visitors and approvals counts; attendance with late/absent/leave list; complaints with live SLA timers; today's lead follow-ups; today's visitors; Level-1 approvals and overdue tasks |
| **Employee** | Check-in / check-out, my tasks (click a status to change it), today's follow-ups, assigned tickets, notifications, my projects, my requests, my visitors |

Each role sees only its own menu items (for example, Employees see "My Leads" and don't see Pending Recoveries or Settings).
Every other menu item opens a page describing what that role will be able to do there and which build phase it belongs to.

Business rules from the requirements are in `src/lib/policy.ts`:
- Shift 9:00 AM – 5:30 PM, Monday–Saturday, 15-minute grace time
- Payroll on the 10th of every month
- SLA: Very High 2 hours, High 2 working days, Medium 4 working days, Low 7 working days (Sundays skipped)

## Look & feel

- Colours from the Pinnacle Ecom Service logo: navy blue, teal and white (tokens in `src/app/globals.css`:
  `navy-*` and `brand-*` for teal)
- Logo files in `public/brand/`; app icon in `src/app/icon.png`
- **Phones:** bottom tab bar (Home, Attendance, Staff…) plus "More" for the full menu, card lists instead of
  wide tables, larger buttons, and no zoom when typing. Staff can "Add to Home Screen" to open it like an app.

## Sign in, permissions and office rules

**Sign in** – each employee has a unique User ID and password. Employees can't reset their own password; the
Super Admin resets it. A **suspended** employee can't sign in; **Reinstate** gives the same account back with all
history kept. Demo sign-ins (password `pinnacle@123`): PES-001 Super Admin · PES-002 Admin · PES-003 Supervisor ·
PES-007 Sales · PES-012 Support · PES-010 Reception · PES-006 Accounts.
*Sample mode keeps logins in the browser – real, secure login (hashed passwords, server sessions) comes with the database.*

**Roles & Permissions** (`/settings/roles`, Super Admin) – for every module: No access / View / Add & edit /
Full control, and whose records: Own / Department / Everyone. Two switches: *Can see salaries* and *Can approve
requests*. Ready-made profiles (Super Admin, Admin, Accounts, Supervisor, Sales, Support, Reception, HR Officer,
General Staff) plus per-employee customising. Every change is in the change history. The Super Admin can
**View as** any employee to check exactly what they see.

**Salaries** are visible only to people with *Can see salaries* (Super Admin and Accounts by default) and to the
employee for their own profile. Admin does not see salaries.

**Leave approvals** – Supervisor → Admin → Super Admin (people without a supervisor start at Admin). Each
employee has a *Reports to* supervisor. Rejections need a reason the employee can see.

**Office Policy** (`/settings/policy`, Super Admin) – timings, grace time, working days, late coming as % of the
day's or monthly salary by minutes late (rows you define), half-day rule, absent deduction, per-employee **fixed
fine** instead of %, leave allowance, approval chains, payroll day, **Retention 10%** for everyone, and
**Miscellaneous** deductions per employee (income tax, loans, advances…). Values are checked before saving, each
change has an effective date and is recorded in the history, and a **salary preview** shows the effect.

**Service Charges** (`/crm/services`) – the approved rate list; Super Admin and Admin edit, everyone else views.
Every price change is recorded.

**Notifications** – the bell shows: visitor waiting at reception (to the person being visited), new or moved
leads, complaints assigned, leave/correction requests to approve, and decisions back to the employee.

**Print** – the Print button (top bar) prints any page with the company logo, title, date and who printed it;
lists print exactly as filtered. Each employee has a printable **monthly attendance report** with signature lines.

## Easy to use

- **"What do you want to do?"** – big colourful buttons on every dashboard for each role's most common jobs
  (Check in, Apply for leave, Add a lead, New complaint, Visitor IN…). They open the right form directly.
  On phones the round **+** button shows the same list from any page.
- **A colour for each module** in the menu, the phone tab bar and the page title (Leads purple, Complaints red,
  Visitors amber, Attendance green, Staff blue…), so people find things by colour.
- **A one-line tip** at the top of each page in plain words; tap × to hide it.
- Plain language: "late" and "deadline" instead of technical terms.

## Phase 2 – HRM core

**Employee Profiles** (`/hrm/employees`)
- Searchable list with department, type and status filters; Super Admin can export CSV
- Add / edit form with every field from the requirements: picture, CNIC, contacts, addresses, employment,
  bank details and salary. CNIC and phone numbers format themselves; IBAN, CNIC, phone and email are validated
- Documents: upload CNIC, Father CNIC, CV, Last Education and Other (PDF/JPG/PNG/Word, max 5 MB);
  missing documents are flagged; Super Admin verifies them
- Rules: Admin can add and edit but can't delete, change filing status, or change a locked salary.
  Super Admin can lock salaries and delete. Employees see only their own profile and send change requests,
  which Admin approves

**Attendance** (`/hrm/attendance`)
- Daily sheet for any date: check in/out, hours, status (present, late after the 15-minute grace, absent,
  on leave, holiday, Sunday off). Super Admin can edit any record; the edit is noted
- Monthly summary: a colour strip for every day plus present / late / absent / leave counts and hours
- Leave requests: Casual, Sick, Annual and Short Leave. Admin approves, rejects or forwards to Super Admin.
  Working days exclude Sundays and holidays; yearly balances are checked (10 casual, 8 sick, 14 annual –
  placeholders until set in Office Policy)
- Attendance corrections: employees request a fix for a missed punch; approval updates the record
- Holidays: Super Admin publishes the calendar (fixed national holidays are pre-loaded; add Eid each year)
- Employee view: check in / check out, month calendar, leave balance, apply for leave, fix a punch

The dashboards now read today's attendance and the leave/correction approvals from the same data.

## Phase 3 – CRM core

**Client Profiles** (`/crm/clients`) – all fields from the requirements (customer name, contact, WhatsApp, CNIC, city,
address, business name/contact/address) with format checks. Each client page shows its full history: leads,
tickets, calls and chats, with one-tap Call and WhatsApp. Super Admin can archive, merge duplicates, delete, and
import / export Excel-compatible CSV (template included). Admin can add and edit but not delete.
Employees see only clients linked to their leads, tickets or projects, without CNIC.

**Leads** (`/crm/leads`) – source (Manual, Website, Social Media, Other), service of interest and agent.
Pipeline tabs (New → Contacted → Follow-up → Converted / Lost) and a "Due today" list. Each lead has a contact
timeline – 1st contact, 2nd contact, then Follow-up #1, #2… – each with date/time, channel (Call/Chat), client
response and Agent (filled in automatically). Logging a contact sets the next follow-up reminder. Converting a
lead creates the client profile. Super Admin reassigns leads and can switch on round-robin auto-assignment.

**Complaints & Queries** (`/crm/complaints`) – Complain / Query / Request with priority and a live SLA timer
(Very High 2 hours, High 2, Medium 4, Low 7 working days – Super Admin can change these). Past-SLA alert,
"due within 2 hours" list, activity notes, status changes, reassignment and direct close by management.
Employees see and update only their own tickets.

**Visitor Register** (`/crm/visitors`) – Visitor IN with name, contact, CNIC, purpose and who they meet;
time IN is automatic and OUT is one tap. Any day can be viewed; Super Admin can search and export.
Employees see visitors who came to meet them (Reception staff can log).

**Call & Chat Records** (`/crm/calls-chats`) – calls (incoming/outgoing, extension, purpose, description) and
chats (WhatsApp, web chat, email). The agent and extension are filled in automatically. Super Admin assigns
extension numbers and exports. Employees see and add their own.

The dashboards now read follow-ups, tickets, visitors and lead numbers from the same CRM data.

## Phase 4 – Billing

**Invoices & Quotations** (`/crm/invoices`) – make a quotation, mark it sent, and when the client agrees turn it
into an invoice with one click. Prices come from Service Charges (only Full-control users can change a rate or add
a custom line). Discount % is limited by level (Billing Settings). A voucher code is checked against the
customer's phone number and marked used. Payment terms follow the company T&C: development services are paid
20 / 50 / 30, everything else 100% in advance (included in the first instalment). Other invoices can be split into
3 instalments after approval. **Invoices are never deleted** – the person who made it asks for cancellation with a
reason and proof, and it goes through the approval chain. A4 print with letterhead, bank account and T&C on page 2.
Accounts records payments and prints a receipt; the responsible person is notified.

**Pending Recoveries** (`/crm/recoveries`) – balance by invoice and by person responsible, overdue instalments,
due this week, CSV export.

**Discount Vouchers** (`/crm/vouchers`) – one-time codes (PV-XXXXX) tied to the customer's phone, with expiry,
"check a voucher" and a WhatsApp message.

**Notice Board** (`/notices`) – Admin and Super Admin post notices; everyone gets a bell notification.

**Billing Settings** (`/settings/billing`, Super Admin) – company details, bank accounts (sample numbers until
replaced), tax, T&C text, discount limits, voucher validity, approval chains for cancellation and instalments.

## Phase 5 – Payroll

**Payroll & Salary Slips** (`/hrm/payroll`) – on the 10th the salaries for the month before are generated
automatically from the fixed rules (Basic BA-01, Benefits BE-061, Retention, Miscellaneous, Advance/Loan) and stay
"Approval pending" – hidden from employees – until the Super Admin approves (all at once or selected people).
Super Admin, Admin and Accounts can add one-time Allowances (A-031), Bonus (B-021), Incentive (I-041) and Fines
(F-051) per employee, change retention % for the month, and correct a salary after approval (with a reason; the
employee is notified). Retention is 15% of gross by default. Attendance (late/absent) shows under Fines.
Super Admin and Admin set a salary status per employee (Creation in Process, Correction in Process, Disbursed,
Disbursement Delay, On Hold, Freeze); the Disbursement record shows who was paid. Employees see their status on the
dashboard and can Appeal when on hold or frozen (goes to Admin in Requests & Approvals).

**Payroll Setup** (`/hrm/payroll/setup`) – retention % per employee, Miscellaneous per employee (fixed or %,
Super Admin only), and add bonuses, allowances, incentives, fines or benefits to many employees at once.

**Recoverable Dues** (`/hrm/dues`) – advances and loans with a monthly instalment, recovered automatically when
payroll is published; cash repayment; write-off by Super Admin.

**Employee Benefits** (`/hrm/benefits`) – health care, travel, residence and other monthly allowances.

**HR Documents** (`/hrm/letters`) – offer, warning, fine, promotion and termination letters with standard wording
(editable). Fine letters are deducted in payroll; promotion updates designation and salary (earlier months keep
the old salary); termination makes the employee In-Active and can suspend the login. Promotion and termination
need the Super Admin.

## Phase 7 – Reports, backups & launch

- **Reports** (`/reports`): pick a month – Attendance, Sales & leads, Support tickets, Billing, Payroll and Expenses, with CSV and print. Supervisors see their department, staff see their own numbers, salary figures only for people allowed to see salaries.
- **Audit Log** (`/settings/audit`, Super Admin): every save, sign-in and failed sign-in. Billing, payroll, expenses, settings and access changes keep the **old and new value** of each record. The table is append-only (database trigger).
- **Backups** (`/settings/backups`, Super Admin): nightly at 2:00 AM PKT (`/api/cron/backup`) to Cloudflare R2 – daily copies 90 days, monthly copies 7 years, uploaded files copied once. Back up now, download any copy, bell alert on failure.
- **Reset is off on the live portal** – the Reset link is hidden and the API refuses to wipe data unless `ALLOW_SAMPLE_RESET=true` (test copies only). Cron jobs refuse to run without `CRON_SECRET`.
- **Import Data** (`/settings/import`): employees and clients from CSV, with templates and a row-by-row error list.
- **Help & Training** (`/help`): short guides, each shown only to people who use that page.
- **Go-live checklist**: [docs/GO-LIVE.md](docs/GO-LIVE.md).

## Security on the live portal

`src/lib/server-policy.ts` decides on the server what each person may see (`redact`) and change (`guard`); saves are merged with everyone else's (`merge3`) and written with a version check. Run `npx tsx scripts/policy-test.ts <recording>` for the security checks.

## Project structure

```
src/
  app/
    dashboard/page.tsx     picks the dashboard for the current role
    [...slug]/page.tsx     placeholder page for modules not built yet
  components/
    shell.tsx              sidebar + top bar (role switch)
    role-context.tsx       TEMPORARY role switch – replace with login session
    dashboards/            super-admin.tsx, admin.tsx, employee.tsx
    widgets.tsx, ui.tsx    shared cards, badges, lists, charts
  lib/
    roles.ts               roles, menu, and what each role can do per module
    policy.ts              office timings, payroll date, SLA rules
    types.ts               record shapes (future database tables)
    data.ts                SAMPLE DATA for dashboards – replace with database queries
    hr-types.ts            HRM record shapes (employees, punches, leaves, corrections, holidays)
    hr-seed.ts             SAMPLE HR DATA
    dates.ts               date/time helpers
  components/hr-store.tsx  HR data + actions (add employee, check in, approve leave…), saved in the browser
  components/hr/           employee form, profile, documents, attendance screens
  components/crm-store.tsx CRM data + actions (leads, follow-ups, tickets, visitors, calls, chats), saved in the browser
  components/crm/          shared CRM pieces: SLA timer, client form, filters, role scoping
  lib/crm-types.ts         CRM record shapes;  lib/crm-seed.ts – SAMPLE CRM DATA
  app/crm/                 clients, leads, complaints, visitors, calls-chats
  app/hrm/employees/       list, new, [id]
  app/hrm/attendance/      attendance page
```

## Next steps

1. **Database** – create tables matching `src/lib/types.ts`, then replace the functions in `src/lib/data.ts`
   with database queries. See `docs/DATA-LAYER.md`.
2. **Login** – replace `role-context.tsx` so the role comes from the signed-in user, and remove the
   "Preview as" switch.
3. **Modules** – Phase 6 (tasks, projects, inventory, expenses) and Phase 7 (reports, audit log, backups, launch).
