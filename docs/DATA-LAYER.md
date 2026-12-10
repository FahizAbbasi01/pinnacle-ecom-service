# Connecting the database later

All dashboards read data only through the functions in `src/lib/data.ts`. To switch from sample data to a
real database, rewrite these functions to query the database and return the same types from
`src/lib/types.ts`. No dashboard code needs to change.

| Function in data.ts | Returns | Future table(s) |
|---|---|---|
| `EMPLOYEES`, `employeeName()` | `Employee[]` | `employees` |
| `getAttendanceToday()` | `AttendanceRecord[]` | `attendance` (one row per employee per day) |
| `getLeads()` | `Lead[]` | `leads` |
| `getFollowUpsToday()` | `FollowUp[]` | `lead_followups` |
| `getOpenTickets()` | `Ticket[]` | `tickets` (complaints, queries, requests) |
| `getVisitorsToday()` | `Visitor[]` | `visitors` |
| `getApprovals()` | `ApprovalRequest[]` | `approval_requests` (one engine for leaves, expenses, discounts, letters…) |
| `getTasks()` | `Task[]` | `tasks` |
| `getProjects()` | `Project[]` | `projects`, `project_updates` |
| `getFinance()` | `FinanceSummary` | computed from `invoices`, `payments`, `expenses`, `recoverable_dues` |
| `getNotices()` | `Notice[]` | `notifications` |

Notes:
- `getOpenTickets()` returns only the ticket and its priority. The SLA due time is calculated in
  `src/lib/policy.ts`, so if the Super Admin changes SLA rules, store them in a `settings` table and load them there.
- The functions are synchronous today. When they call a database they become `async`; the dashboard pages
  will then load data with `await` (or a data-fetching hook) before rendering.
- Employee view uses `CURRENT_EMPLOYEE_ID`. After login is added, use the signed-in user's employee id instead.

## Phase 2 – HRM tables

HR data lives in `src/components/hr-store.tsx`. Each list maps to a table and each action to an insert/update:

| Store list / action | Future table | Notes |
|---|---|---|
| `employees`, `addEmployee`, `saveEmployee`, `deleteEmployee` | `employees` | `salary_locked`, `filing_status` columns; delete only for Super Admin |
| `employees[].documents`, `addDocument`, `verifyDocument` | `employee_documents` | store the file in storage (e.g. Supabase Storage) and save the path |
| `punches`, `checkIn`, `checkOut`, `setPunch` | `attendance` | unique (employee_id, date); keep `edited_by` for the audit log |
| `leaves`, `applyLeave`, `decideLeave` | `leave_requests` | stage: pending_l1 → pending_l2 → approved/rejected |
| `corrections`, `requestCorrection`, `decideCorrection` | `attendance_corrections` | approving updates the `attendance` row |
| `profileChanges`, `requestProfileChange`, `decideProfileChange` | `profile_change_requests` | approving updates the `employees` row |
| `holidays`, `addHoliday`, `removeHoliday` | `holidays` | |

Day status (present / late / absent / leave / holiday / off) is **calculated**, not stored – see `statusOf()`.
Keep it that way in the database too (a view or a query), so changing the grace time or adding a holiday updates past days automatically.
