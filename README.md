# Pinnacle Office – CRM & HRM

Web-based office software for **Pinnacle Ecom Services SMC Pvt. Ltd**.

This first version contains the **three dashboards** (Super Admin, Admin, Employee), the full sidebar for each
role, and placeholder pages for every module in the requirements document. It runs on **sample data**; the
database and login are connected in the next step.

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
    data.ts                SAMPLE DATA – replace with database queries
```

## Next steps

1. **Database** – create tables matching `src/lib/types.ts`, then replace the functions in `src/lib/data.ts`
   with database queries. See `docs/DATA-LAYER.md`.
2. **Login** – replace `role-context.tsx` so the role comes from the signed-in user, and remove the
   "Preview as" switch.
3. **Modules** – build HRM core (Phase 2) and CRM core (Phase 3) pages in place of the placeholders.
