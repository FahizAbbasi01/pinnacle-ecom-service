# Pinnacle Office – CRM & HRM

Web-based office software for **Pinnacle Ecom Services SMC Pvt. Ltd**.

Built so far:
- **Phase 1 (UI):** three dashboards (Super Admin, Admin, Employee) and a role-based sidebar
- **Phase 2 – HRM core:** employee profiles with documents, and attendance with leaves, corrections and holidays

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
  app/hrm/employees/       list, new, [id]
  app/hrm/attendance/      attendance page
```

## Next steps

1. **Database** – create tables matching `src/lib/types.ts`, then replace the functions in `src/lib/data.ts`
   with database queries. See `docs/DATA-LAYER.md`.
2. **Login** – replace `role-context.tsx` so the role comes from the signed-in user, and remove the
   "Preview as" switch.
3. **Modules** – build CRM core (Phase 3) in place of the placeholders.
