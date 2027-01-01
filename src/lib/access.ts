/**
 * PERMISSIONS
 * -----------
 * For every module the Super Admin sets, per employee:
 *   level: 0 No access · 1 View only · 2 Add & edit · 3 Full control (delete, export, reassign…)
 *   scope: own · dept (their department) · all
 * plus two switches: can see salaries, can approve requests.
 *
 * Employees get a ready-made profile (Sales, Support, Reception…) and can be changed one module at a time.
 */
import type { Role } from "./roles";

export type Level = 0 | 1 | 2 | 3;
export type Scope = "own" | "dept" | "all";
export type ModulePerm = { level: Level; scope: Scope };

export const LEVELS: { value: Level; label: string; short: string }[] = [
  { value: 0, label: "No access", short: "None" },
  { value: 1, label: "View only", short: "View" },
  { value: 2, label: "Add & edit", short: "Edit" },
  { value: 3, label: "Full control", short: "Full" },
];
export const SCOPES: { value: Scope; label: string }[] = [
  { value: "own", label: "Own only" },
  { value: "dept", label: "Their department" },
  { value: "all", label: "Everyone" },
];

/** Every module that permissions apply to, in menu order. */
export const PERM_MODULES: { slug: string; label: string; group: string; scoped: boolean }[] = [
  { slug: "requests", label: "Requests & Approvals", group: "Office", scoped: true },
  { slug: "notices", label: "Notice Board", group: "Office", scoped: false },
  { slug: "reports", label: "Reports", group: "Office", scoped: true },
  { slug: "crm/clients", label: "Client Profiles", group: "CRM", scoped: true },
  { slug: "crm/leads", label: "Leads", group: "CRM", scoped: true },
  { slug: "crm/complaints", label: "Complaints & Queries", group: "CRM", scoped: true },
  { slug: "crm/visitors", label: "Visitor Register", group: "CRM", scoped: true },
  { slug: "crm/calls-chats", label: "Call & Chat Records", group: "CRM", scoped: true },
  { slug: "crm/invoices", label: "Invoices & Quotations", group: "CRM", scoped: true },
  { slug: "crm/services", label: "Service Charges", group: "CRM", scoped: false },
  { slug: "crm/recoveries", label: "Pending Recoveries", group: "CRM", scoped: true },
  { slug: "crm/vouchers", label: "Discount Vouchers", group: "CRM", scoped: true },
  { slug: "hrm/employees", label: "Employee Profiles", group: "HRM", scoped: true },
  { slug: "hrm/attendance", label: "Attendance & Leave", group: "HRM", scoped: true },
  { slug: "hrm/payroll", label: "Payroll & Salary Slips", group: "HRM", scoped: true },
  { slug: "hrm/tasks", label: "Targets & Tasks", group: "HRM", scoped: true },
  { slug: "hrm/projects", label: "Projects & Tracking", group: "HRM", scoped: true },
  { slug: "hrm/inventory", label: "Inventory", group: "HRM", scoped: true },
  { slug: "hrm/expenses", label: "Expenses", group: "HRM", scoped: true },
  { slug: "hrm/dues", label: "Recoverable Dues", group: "HRM", scoped: true },
  { slug: "hrm/approvals", label: "Approvals", group: "HRM", scoped: true },
  { slug: "hrm/benefits", label: "Employee Benefits", group: "HRM", scoped: true },
  { slug: "hrm/letters", label: "HR Documents", group: "HRM", scoped: true },
  { slug: "settings/policy", label: "Office Policy", group: "System", scoped: false },
  { slug: "settings/roles", label: "Roles & Permissions", group: "System", scoped: false },
  { slug: "settings/billing", label: "Billing Settings", group: "System", scoped: false },
  { slug: "settings/audit", label: "Audit Log", group: "System", scoped: false },
  { slug: "settings/backups", label: "Backups", group: "System", scoped: false },
  { slug: "settings/trash", label: "Trash", group: "System", scoped: false },
  { slug: "settings/import", label: "Import Data", group: "System", scoped: false },
];

export interface Profile {
  id: string;
  name: string;
  description: string;
  /** Which dashboard the person sees. */
  panel: Role;
  perms: Record<string, ModulePerm>;
  salary: boolean;
  approve: boolean;
}

export interface Account {
  employeeId: string;
  userId: string;
  /** Sign-in email set by the Super Admin (optional). Employees can sign in with this or the User ID. */
  email?: string;
  /** Sample mode only – replaced by secure hashed passwords when the database and login are connected. */
  password: string;
  profileId: string;
  /** Per-employee changes on top of the profile. */
  overrides: Record<string, ModulePerm>;
  salary?: boolean;
  approve?: boolean;
  suspended: boolean;
}

export interface AccessLog {
  at: string;
  byId: string;
  text: string;
}

const P = (level: Level, scope: Scope = "all"): ModulePerm => ({ level, scope });
const all = (level: Level): Record<string, ModulePerm> => Object.fromEntries(PERM_MODULES.map((m) => [m.slug, P(level)]));

export const NONE: ModulePerm = { level: 0, scope: "own" };

export function defaultProfiles(): Profile[] {
  return [
    {
      id: "superadmin", name: "Super Admin", panel: "superadmin", salary: true, approve: true,
      description: "Owner. Full control of everything. Cannot be restricted.",
      perms: all(3),
    },
    {
      id: "admin", name: "Admin", panel: "admin", salary: true, approve: true,
      description: "Executive manager. Runs CRM and HR day to day, creates and corrects salaries.",
      perms: {
        ...all(3),
        "requests": P(2, "all"), "hrm/payroll": P(3), "hrm/dues": P(1), "settings/policy": NONE, "settings/roles": NONE, "settings/billing": P(1), "settings/audit": NONE, "settings/backups": NONE, "settings/trash": NONE, "settings/import": NONE, "reports": P(1),
      },
    },
    {
      id: "accounts", name: "Accounts", panel: "employee", salary: true, approve: false,
      description: "Payroll, salary slips, billing and recoveries.",
      perms: {
        "crm/clients": P(1), "crm/complaints": P(2, "own"), "crm/calls-chats": P(1), "crm/invoices": P(3), "crm/services": P(1), "crm/recoveries": P(3), "crm/vouchers": P(2),
        "crm/visitors": P(1, "own"), "hrm/employees": P(1), "hrm/attendance": P(1), "hrm/payroll": P(3), "reports": P(1),
        "hrm/expenses": P(3), "hrm/dues": P(3), "hrm/benefits": P(2), "hrm/tasks": P(2, "own"), "hrm/projects": P(1, "own"),
      },
    },
    {
      id: "supervisor", name: "Supervisor", panel: "employee", salary: false, approve: true,
      description: "Department head. Sees and approves for their own team.",
      perms: {
        "crm/clients": P(2), "crm/leads": P(3, "dept"), "crm/complaints": P(3, "dept"), "crm/visitors": P(1, "own"),
        "crm/calls-chats": P(2, "all"), "crm/services": P(1), "crm/invoices": P(2, "dept"), "crm/recoveries": P(1, "dept"), "crm/vouchers": P(2, "dept"), "reports": P(1, "dept"),
        "hrm/employees": P(1, "dept"), "hrm/attendance": P(2, "dept"), "hrm/tasks": P(3, "dept"),
        "hrm/projects": P(2, "dept"), "hrm/expenses": P(2, "own"), "hrm/approvals": P(2, "dept"),
      },
    },
    {
      id: "sales", name: "Sales", panel: "employee", salary: false, approve: false,
      description: "Sales officers: their own leads, follow-ups, calls and chats.",
      perms: {
        "crm/clients": P(2), "crm/leads": P(2, "own"), "crm/complaints": P(2, "own"), "crm/visitors": P(1, "own"),
        "crm/calls-chats": P(2, "all"), "crm/services": P(1), "crm/invoices": P(2, "own"), "crm/recoveries": P(1, "own"), "crm/vouchers": P(2, "own"),
        "hrm/employees": P(1, "own"), "hrm/attendance": P(2, "own"), "hrm/tasks": P(2, "own"), "hrm/projects": P(1, "own"),
        "hrm/expenses": P(2, "own"),
      },
    },
    {
      id: "support", name: "Support", panel: "employee", salary: false, approve: false,
      description: "Support officers: complaints and queries assigned to them.",
      perms: {
        "crm/clients": P(1), "crm/complaints": P(2, "own"), "crm/visitors": P(1, "own"), "crm/calls-chats": P(2, "all"),
        "crm/services": P(1), "hrm/employees": P(1, "own"), "hrm/attendance": P(2, "own"), "hrm/tasks": P(2, "own"),
        "hrm/projects": P(1, "own"), "hrm/expenses": P(2, "own"),
      },
    },
    {
      id: "reception", name: "Reception", panel: "employee", salary: false, approve: false,
      description: "Front desk: visitor register, calls and new clients.",
      perms: {
        "crm/clients": P(2), "crm/complaints": P(2, "own"), "crm/visitors": P(2), "crm/calls-chats": P(2, "all"),
        "crm/services": P(1), "hrm/employees": P(1, "own"), "hrm/attendance": P(2, "own"), "hrm/tasks": P(2, "own"),
        "hrm/expenses": P(2, "own"),
      },
    },
    {
      id: "hr", name: "HR Officer", panel: "employee", salary: false, approve: false,
      description: "Staff records, documents, attendance and HR letters (no salaries).",
      perms: {
        "crm/services": P(1), "crm/complaints": P(2, "own"), "crm/calls-chats": P(1), "crm/visitors": P(1, "own"), "hrm/employees": P(2), "hrm/attendance": P(3),
        "hrm/benefits": P(2), "hrm/letters": P(2), "hrm/tasks": P(2, "own"), "hrm/expenses": P(2, "own"),
      },
    },
    {
      id: "staff", name: "General Staff", panel: "employee", salary: false, approve: false,
      description: "Own profile, own attendance and leave, own tasks.",
      perms: {
        "crm/services": P(1), "crm/visitors": P(1, "own"), "crm/calls-chats": P(1), "hrm/employees": P(1, "own"), "hrm/attendance": P(2, "own"),
        "hrm/tasks": P(2, "own"), "hrm/projects": P(1, "own"), "hrm/expenses": P(2, "own"),
      },
    },
  ];
}

/**
 * Brings access settings saved by an older version up to date without losing
 * changes the owner made. v2: every department except General Staff can raise
 * and pass on tickets.
 */
export const ACCESS_VERSION = 7;
export function migrateAccess<T extends { profiles: Profile[]; version?: number }>(s: T): T {
  const v = s.version ?? 1;
  if (v >= ACCESS_VERSION) return s;
  const ticketFor = ["sales", "accounts", "hr", "reception", "support"];
  const profiles = s.profiles.map((p0) => {
    let p = p0;
    // v4: every department sees the whole call & chat history.
    // v7: Reports – Admin all, supervisors their department, Accounts all (finance).
    if (v < 7) {
      const cur = p.perms["reports"];
      if (!cur || cur.level < 1) {
        if (p.id === "admin" || p.id === "accounts") p = { ...p, perms: { ...p.perms, reports: { level: 1, scope: "all" } } };
        if (p.id === "supervisor") p = { ...p, perms: { ...p.perms, reports: { level: 1, scope: "dept" } } };
      }
      if (p.id === "admin") p = { ...p, perms: { ...p.perms, "settings/audit": { level: 0, scope: "all" }, "settings/backups": { level: 0, scope: "all" }, "settings/trash": { level: 0, scope: "all" }, "settings/import": { level: 0, scope: "all" } } };
    }
    // v6: Payroll update – Admin creates, edits and sees salaries.
    if (v < 6 && p.id === "admin") p = { ...p, salary: true, perms: { ...p.perms, "hrm/payroll": { level: 3, scope: "all" } } };
    // v5: Billing – sales and supervisors make quotations/invoices and vouchers; billing settings.
    if (v < 5) {
      const set = (slug: string, perm: ModulePerm) => {
        const cur = p.perms[slug];
        if (!cur || cur.level < perm.level) p = { ...p, perms: { ...p.perms, [slug]: { level: perm.level, scope: cur?.scope && cur.level > 0 ? cur.scope : perm.scope } } };
      };
      if (p.id === "sales") { set("crm/invoices", P(2, "own")); set("crm/vouchers", P(2, "own")); set("crm/recoveries", P(1, "own")); }
      if (p.id === "supervisor") { set("crm/invoices", P(2, "dept")); set("crm/vouchers", P(2, "dept")); set("crm/recoveries", P(1, "dept")); }
      if (p.id === "admin") set("settings/billing", P(1));
    }
    if (v < 4 && p.id !== "superadmin") {
      const cur = p.perms["crm/calls-chats"];
      p = { ...p, perms: { ...p.perms, "crm/calls-chats": { level: Math.max(1, cur?.level ?? 1) as Level, scope: "all" as Scope } } };
    }
    // v3: Admin reads every internal request (Super Admin always does).
    if (p.id === "admin") {
      const cur = p.perms["requests"];
      if (!cur || cur.scope !== "all") return { ...p, perms: { ...p.perms, requests: { level: Math.max(2, cur?.level ?? 2) as Level, scope: "all" as Scope } } };
      return p;
    }
    if (v >= 2 || !ticketFor.includes(p.id)) return p;
    const cur = p.perms["crm/complaints"];
    if (cur && cur.level >= 2) return p;
    return { ...p, perms: { ...p.perms, "crm/complaints": { level: 2 as Level, scope: cur?.scope ?? "own" } } };
  });
  return { ...s, profiles, version: ACCESS_VERSION };
}

/** Sample accounts: User ID PES-001 … with the same demo password. */
export const DEMO_PASSWORD = "pinnacle@123";

export function defaultAccounts(): Record<string, Account> {
  const map: Record<string, string> = {
    E01: "superadmin", E02: "admin", E03: "supervisor", E04: "supervisor", E05: "sales", E06: "accounts", E07: "sales",
    E08: "support", E09: "staff", E10: "reception", E11: "sales", E12: "support", E13: "staff", E14: "accounts",
    E15: "sales", E16: "support", E17: "staff", E18: "sales", E19: "support", E20: "hr", E21: "sales", E22: "staff",
  };
  return Object.fromEntries(
    Object.entries(map).map(([id, profileId]) => [
      id,
      { employeeId: id, userId: `PES-${id.slice(1).padStart(3, "0")}`, password: DEMO_PASSWORD, profileId, overrides: {}, suspended: false },
    ]),
  );
}

/**
 * The permission that applies to one person for one module.
 * Everyone always keeps their own profile (view) and their own attendance & leave (add).
 */
export function effectivePerm(profile: Profile | undefined, account: Account | undefined, slug: string): ModulePerm {
  if (profile?.id === "superadmin") return { level: 3, scope: "all" };
  const p = account?.overrides[slug] ?? profile?.perms[slug] ?? NONE;
  // Everyone reads the notice board and sees their own slips, dues, benefits and letters.
  if (["notices", "help", "reports", "hrm/payroll", "hrm/dues", "hrm/benefits", "hrm/letters"].includes(slug) && p.level < 1) return { level: 1, scope: "own" };
  // Everyone can send requests and take part in the ones they are in.
  if (slug === "requests" && p.level < 2) return { level: 2, scope: p.level >= 1 ? p.scope : "own" };
  if (slug === "hrm/employees" && p.level < 1) return { level: 1, scope: "own" };
  if (slug === "hrm/attendance" && p.level < 2 && p.scope === "own") return { level: 2, scope: "own" };
  if (slug === "hrm/attendance" && p.level < 1) return { level: 2, scope: "own" };
  return p;
}
