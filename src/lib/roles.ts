import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, Contact, Target, MessageSquareWarning, DoorOpen, PhoneCall,
  FileText, Tags, HandCoins, BadgePercent, IdCard, CalendarCheck, Wallet,
  ListTodo, FolderKanban, Boxes, Receipt, CheckCheck, HeartHandshake,
  FileSignature, Settings, ShieldCheck, Send, Megaphone, Landmark,
  BarChart3, History, DatabaseBackup, Trash2, Upload, LifeBuoy,
} from "lucide-react";

export type Role = "superadmin" | "admin" | "employee";

export const ROLES: { id: Role; label: string; short: string; person: string; employeeId: string }[] = [
  { id: "superadmin", label: "Super Admin", short: "Super", person: "Imran Qureshi", employeeId: "E01" },
  { id: "admin", label: "Admin", short: "Admin", person: "Sana Malik", employeeId: "E02" },
  { id: "employee", label: "Employee", short: "Staff", person: "Bilal Ahmed", employeeId: "E07" },
];

/** The signed-in person's employee id ("Agent: Auto" on CRM records). */
export function actorId(role: Role): string {
  return ROLES.find((r) => r.id === role)!.employeeId;
}

/** Bottom tab bar on phones: the four most-used pages per role, plus "More". */
export const MOBILE_TABS: Record<Role, { slug: string; label: string }[]> = {
  superadmin: [
    { slug: "dashboard", label: "Home" },
    { slug: "crm/leads", label: "Leads" },
    { slug: "crm/complaints", label: "Tickets" },
    { slug: "hrm/attendance", label: "Attendance" },
  ],
  admin: [
    { slug: "dashboard", label: "Home" },
    { slug: "crm/leads", label: "Leads" },
    { slug: "crm/complaints", label: "Tickets" },
    { slug: "hrm/attendance", label: "Attendance" },
  ],
  employee: [
    { slug: "dashboard", label: "Home" },
    { slug: "crm/leads", label: "Leads" },
    { slug: "crm/complaints", label: "Tickets" },
    { slug: "hrm/attendance", label: "Attendance" },
  ],
};

export type NavItem = {
  slug: string;
  icon: LucideIcon;
  /** Label per role. A role missing here cannot see the item. */
  labels: Partial<Record<Role, string>>;
  /** Build phase from the project plan, shown on placeholder pages. */
  phase: number;
  summary: Partial<Record<Role, string>>;
};

export type NavGroup = { title: string; items: NavItem[] };

const all = (label: string) => ({ superadmin: label, admin: label, employee: label });

export const NAV: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { slug: "dashboard", icon: LayoutDashboard, labels: all("Dashboard"), phase: 1, summary: {} },
      {
        slug: "reports", icon: BarChart3, phase: 7,
        labels: { superadmin: "Reports", admin: "Reports", employee: "Team Reports" },
        summary: {
          superadmin: "Monthly reports for attendance, sales, support, billing, payroll and expenses.",
          admin: "Monthly reports for attendance, sales, support and billing.",
          employee: "Reports for your team.",
        },
      },
      {
        slug: "help", icon: LifeBuoy, phase: 7,
        labels: { superadmin: "Help & Training", admin: "Help & Training", employee: "Help & Training" },
        summary: { superadmin: "How to use the portal.", admin: "How to use the portal.", employee: "How to use the portal." },
      },
      {
        slug: "notices", icon: Megaphone, phase: 4,
        labels: { superadmin: "Notice Board", admin: "Notice Board", employee: "Notice Board" },
        summary: {
          superadmin: "Post announcements for all staff.",
          admin: "Post announcements for all staff.",
          employee: "Announcements from the management.",
        },
      },
      {
        slug: "requests", icon: Send, phase: 1,
        labels: { superadmin: "Requests & Approvals", admin: "Requests & Approvals", employee: "Requests & Approvals" },
        summary: {
          superadmin: "Every internal request in the office with its full discussion.",
          admin: "Every internal request and its discussion; act on the ones sent to you.",
          employee: "Send a request with files to anyone and follow its progress.",
        },
      },
    ],
  },
  {
    title: "CRM",
    items: [
      {
        slug: "crm/clients", icon: Contact, phase: 3,
        labels: { superadmin: "Client Profiles", admin: "Client Profiles", employee: "My Clients" },
        summary: {
          superadmin: "Full database control: add, edit, merge, archive or delete clients; bulk import/export (Excel/CSV).",
          admin: "Create and update client profiles. Permanent delete is Super Admin only.",
          employee: "View basic details of clients linked to your leads or projects.",
        },
      },
      {
        slug: "crm/leads", icon: Target, phase: 3,
        labels: { superadmin: "Leads", admin: "Leads", employee: "My Leads" },
        summary: {
          superadmin: "Lead sources, auto-assignment rules, full follow-up audit and reassignment between agents.",
          admin: "Add leads, record 1st/2nd/multiple follow-ups, set reminders and monitor the team.",
          employee: "Your assigned leads and their follow-ups (date/time, channel, response).",
        },
      },
      {
        slug: "crm/complaints", icon: MessageSquareWarning, phase: 3,
        labels: { superadmin: "Complaints & Queries", admin: "Complaints & Queries", employee: "My Tickets" },
        summary: {
          superadmin: "Configure SLA rules, receive overdue alerts, close or reassign any ticket.",
          admin: "Log complaints, queries and requests, assign staff and resolve within SLA.",
          employee: "Your assigned tickets with SLA deadlines and resolution notes.",
        },
      },
      {
        slug: "crm/visitors", icon: DoorOpen, phase: 3,
        labels: { superadmin: "Visitor Register", admin: "Visitor Register", employee: "My Visitors" },
        summary: {
          superadmin: "Filter and export every visitor record.",
          admin: "Log each visitor: name, contact, CNIC, purpose, time in/out, meet to.",
          employee: "Visitors who came to meet you (reception staff can log IN/OUT).",
        },
      },
      {
        slug: "crm/calls-chats", icon: PhoneCall, phase: 3,
        labels: { superadmin: "Call & Chat Records", admin: "Call & Chat Records", employee: "My Calls & Chats" },
        summary: {
          superadmin: "Monitor and audit all call and chat logs; assign extension numbers.",
          admin: "View, verify and enter call and chat records (WhatsApp, web chat, email).",
          employee: "View and add your own call and chat logs.",
        },
      },
      {
        slug: "crm/invoices", icon: FileText, phase: 4,
        labels: { superadmin: "Invoices & Quotations", admin: "Invoices & Quotations", employee: "My Invoices & Quotations" },
        summary: {
          superadmin: "All quotations and invoices, payments and cancellation approvals.",
          admin: "Prepare quotations and invoices, record payments and approve cancellations.",
          employee: "Make quotations, turn them into invoices and follow your payments.",
        },
      },
      {
        slug: "crm/services", icon: Tags, phase: 4,
        labels: { superadmin: "Service Charges", admin: "Service Charges", employee: "Service Charges" },
        summary: {
          superadmin: "Create, update and lock the master rate list used in quotations and invoices.",
          admin: "Look up approved rates and apply them to quotations and invoices.",
          employee: "View service charges.",
        },
      },
      {
        slug: "crm/recoveries", icon: HandCoins, phase: 4,
        labels: { superadmin: "Pending Recoveries", admin: "Pending Recoveries", employee: "My Recoveries" },
        summary: {
          superadmin: "Track all pending client payments.",
          admin: "Follow up on pending client payments and record receipts.",
        },
      },
      {
        slug: "crm/vouchers", icon: BadgePercent, phase: 4,
        labels: { superadmin: "Discount Vouchers", admin: "Discount Vouchers", employee: "My Vouchers" },
        summary: {
          superadmin: "Set voucher limits, approve high-value vouchers, expire or cancel any voucher.",
          admin: "Issue vouchers within approved limits (% or PKR value, purpose, validity).",
          employee: "Request a discount voucher for a client, if policy allows.",
        },
      },
    ],
  },
  {
    title: "HRM",
    items: [
      {
        slug: "hrm/employees", icon: IdCard, phase: 2,
        labels: { superadmin: "Employee Profiles", admin: "Employee Profiles", employee: "My Profile" },
        summary: {
          superadmin: "Create, edit, lock or delete biodata; verify documents; set salary and employment type.",
          admin: "Create profiles and upload documents. Salary lock and delete are Super Admin only.",
          employee: "Your profile, documents and bank details; request contact/address changes.",
        },
      },
      {
        slug: "hrm/attendance", icon: CalendarCheck, phase: 2,
        labels: { superadmin: "Attendance", admin: "Attendance", employee: "My Attendance" },
        summary: {
          superadmin: "Edit or regularize any attendance, publish holidays, set late/absent deduction rules.",
          admin: "Daily check-in/out sheet; approve attendance corrections.",
          employee: "Your daily check-in/out, monthly summary and correction requests.",
        },
      },
      {
        slug: "hrm/payroll", icon: Wallet, phase: 5,
        labels: { superadmin: "Payroll & Salary Slips", admin: "Payroll & Salary Slips", employee: "My Salary Slips" },
        summary: {
          superadmin: "Generate and approve payroll on the 10th; export bank transfer sheet; publish slips.",
          admin: "Verify attendance, leaves, overtime and deductions before the 10th payroll run.",
          employee: "View and download your monthly salary slip.",
        },
      },
      {
        slug: "hrm/tasks", icon: ListTodo, phase: 6,
        labels: { superadmin: "Targets & Tasks", admin: "Targets & Tasks", employee: "My Tasks" },
        summary: {
          superadmin: "Assign department and individual targets; evaluate completion rate.",
          admin: "Assign daily/weekly tasks and track progress.",
          employee: "Your tasks and targets; update status and submit work updates.",
        },
      },
      {
        slug: "hrm/projects", icon: FolderKanban, phase: 6,
        labels: { superadmin: "Projects & Tracking", admin: "Projects & Tracking", employee: "My Projects" },
        summary: {
          superadmin: "Create projects, change officers, approve stages and final delivery.",
          admin: "Create projects, assign officers and update milestones.",
          employee: "Projects you are assigned to; update your progress.",
        },
      },
      {
        slug: "hrm/inventory", icon: Boxes, phase: 6,
        labels: { superadmin: "Inventory", admin: "Inventory", employee: "My Issued Items" },
        summary: {
          superadmin: "Master record of stock and issued assets; approve new stock; audit reports.",
          admin: "Record stock entry, issuance and returns.",
          employee: "Assets issued in your name.",
        },
      },
      {
        slug: "hrm/expenses", icon: Receipt, phase: 6,
        labels: { superadmin: "Expenses", admin: "Expenses", employee: "My Expense Claims" },
        summary: {
          superadmin: "View expenses by category, set monthly limits, approve or reject large expenses.",
          admin: "Record daily office expenses with receipts and forward for approval.",
          employee: "Submit reimbursement claims with receipts and track status.",
        },
      },
      {
        slug: "hrm/dues", icon: HandCoins, phase: 5,
        labels: { superadmin: "Recoverable Dues", admin: "Recoverable Dues", employee: "My Dues & Advances" },
        summary: {
          superadmin: "Track balances, advances and fines; set recovery schedules; clear or write off.",
          admin: "Follow up on dues and record payments.",
          employee: "Your advances, loans and installment status.",
        },
      },
      {
        slug: "hrm/approvals", icon: CheckCheck, phase: 1,
        labels: { superadmin: "Approvals Hub", admin: "Approvals", employee: "My Requests" },
        summary: {
          superadmin: "Every pending request (leaves, advances, discounts, expenses, project closures, HR letters) on one screen.",
          admin: "Level-1 approval of leaves, short leaves, attendance corrections and minor requests.",
          employee: "Status of your leave requests, corrections and claims.",
        },
      },
      {
        slug: "hrm/benefits", icon: HeartHandshake, phase: 5,
        labels: { superadmin: "Employee Benefits", admin: "Employee Benefits", employee: "My Benefits" },
        summary: {
          superadmin: "Define health care, travel, residence and other benefit slabs; link to payroll.",
          admin: "Track benefit records and claims.",
          employee: "Your active benefits and limits.",
        },
      },
      {
        slug: "hrm/letters", icon: FileSignature, phase: 5,
        labels: { superadmin: "HR Documents", admin: "HR Documents", employee: "My Letters" },
        summary: {
          superadmin: "Manage templates; issue offer, promotion, warning, fine and termination letters.",
          admin: "Draft offer, warning and fine letters. Promotion and termination need Super Admin.",
          employee: "View and download your issued letters.",
        },
      },
    ],
  },
  {
    title: "System",
    items: [
      {
        slug: "settings/roles", icon: ShieldCheck, phase: 1,
        labels: { superadmin: "Roles & Permissions" },
        summary: { superadmin: "Permission matrix (View, Add, Edit, Delete, Export) for the Admin and Employee panels." },
      },
      {
        slug: "settings/policy", icon: Settings, phase: 1,
        labels: { superadmin: "Office Policy" },
        summary: { superadmin: "Office timings, grace time, late fines, payroll date, audit logs and backups." },
      },
      {
        slug: "settings/billing", icon: Landmark, phase: 4,
        labels: { superadmin: "Billing Settings", admin: "Billing Settings" },
        summary: { superadmin: "Company details, bank accounts, tax, terms & conditions, discount limits and approvals." },
      },
      {
        slug: "settings/audit", icon: History, phase: 7,
        labels: { superadmin: "Audit Log" },
        summary: { superadmin: "Who signed in, and who changed what and when." },
      },
      {
        slug: "settings/backups", icon: DatabaseBackup, phase: 7,
        labels: { superadmin: "Backups" },
        summary: { superadmin: "Nightly backups, download a backup, and data retention." },
      },
      {
        slug: "settings/trash", icon: Trash2, phase: 7,
        labels: { superadmin: "Trash" },
        summary: { superadmin: "Deleted records wait here for 2 days. Restore or delete for good." },
      },
      {
        slug: "settings/import", icon: Upload, phase: 7,
        labels: { superadmin: "Import Data" },
        summary: { superadmin: "Load real employees and clients from Excel (CSV)." },
      },
    ],
  },
];

/** Menu for one person: only modules they may open, with "My …" names when they see only their own records. */
export type MenuItem = NavItem & { label: string };
export function navFor(role: Role, perm: (slug: string) => { level: number; scope: string }): { title: string; items: MenuItem[] }[] {
  return NAV.map((g) => ({
    ...g,
    items: g.items
      .filter((i) => i.slug === "dashboard" || perm(i.slug).level > 0)
      .map((i) => {
        const own = perm(i.slug).scope === "own";
        const label = (own ? i.labels.employee : role === "superadmin" ? i.labels.superadmin : i.labels.admin ?? i.labels.superadmin) ?? i.labels.employee ?? i.slug;
        return { ...i, label };
      }),
  })).filter((g) => g.items.length > 0);
}

/** Display name of a menu item for one person. */
export function navLabel(slug: string, role: Role, own: boolean): string {
  const i = findNavItem(slug);
  if (!i) return "";
  return (own ? i.labels.employee : role === "superadmin" ? i.labels.superadmin : i.labels.admin ?? i.labels.superadmin) ?? i.labels.employee ?? slug;
}

export function findNavItem(slug: string): NavItem | undefined {
  for (const g of NAV) for (const i of g.items) if (i.slug === slug) return i;
  return undefined;
}

export const PHASE_NAMES: Record<number, string> = {
  1: "Foundation (login, roles, approvals engine)",
  2: "HRM core",
  3: "CRM core",
  4: "Billing",
  5: "Payroll & HR operations",
  6: "Operations",
  7: "Reports, backups & launch",
};
