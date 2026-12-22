/** Office Policy (set by the Super Admin) and the Service Charges rate list. */

export type Chain = "sup_admin_sa" | "sup_admin" | "sup" | "admin_sa" | "admin";

export const CHAINS: { value: Chain; label: string }[] = [
  { value: "sup_admin_sa", label: "Supervisor → Admin → Super Admin" },
  { value: "sup_admin", label: "Supervisor → Admin" },
  { value: "sup", label: "Supervisor only" },
  { value: "admin_sa", label: "Admin → Super Admin" },
  { value: "admin", label: "Admin only" },
];

export interface LateSlab {
  /** Minutes after the start time (grace time is already counted inside "from"). */
  from: number;
  to: number;
  percent: number;
}

export interface MiscItem {
  id: string;
  label: string;
  amount: number;
}

export interface Policy {
  effectiveFrom: string;
  shiftStart: string; // "09:00"
  shiftEnd: string; // "17:30"
  graceMinutes: number;
  /** 0 = Sunday … 6 = Saturday */
  workingDays: number[];
  late: {
    /** % is taken from one day's salary or from the monthly salary. */
    basis: "day" | "month";
    slabs: LateSlab[];
    /** Later than this many minutes = half-day (50% of the day). 0 = off. */
    halfDayAfter: number;
  };
  /** Unauthorized early check-out: same idea as late coming, measured in minutes before the shift ends. */
  early: {
    basis: "day" | "month";
    /** Minutes before the shift end (grace time is already counted inside "from"). */
    slabs: LateSlab[];
    /** Leaving more than this many minutes early = half-day. 0 = off. */
    halfDayAfter: number;
  };
  /** Days of salary cut for each absent day. */
  absentDays: number;
  leave: { Casual: number; Sick: number; Annual: number; shortPerMonth: number };
  payrollDay: number;
  /** First day the portal counts attendance and payroll (go-live). Earlier days and months are never shown. YYYY-MM-DD */
  startDate: string;
  /** Fixed deduction for every employee, % of basic salary. */
  /** Default retention, % of gross salary (each employee can have their own in Payroll Setup). */
  retentionPercent: number;
  /** Set once retention moved to 15% of gross (payroll update). */
  retentionOfGross?: boolean;
  approvals: { leave: Chain; shortLeave: Chain; correction: Chain };
  /** Employees on a fixed fine per late (Rs) instead of the % rule. */
  fixedFine: Record<string, number>;
  /** Miscellaneous deductions per employee (income tax, loan, advance…). */
  misc: Record<string, MiscItem[]>;
}

export interface Service {
  id: string;
  name: string;
  category: string;
  price: number;
  unit: string;
  /** Description: what is included and how it is delivered. */
  notes: string;
  /** Payment terms (from the company T&C). Missing = worked out from the category. */
  payTerms?: "split_20_50_30" | "advance_100" | "plan";
  /** Bank account shown on invoices for this service (missing = primary account). */
  bankId?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ChangeLog {
  at: string;
  byId: string;
  area: "Office Policy" | "Service Charges" | "Billing Settings";
  text: string;
}

export interface Notification {
  id: string;
  /** An employee id, or "role:admin" / "role:superadmin" for a group. */
  to: string;
  text: string;
  href: string;
  at: string;
  kind: "visitor" | "lead" | "ticket" | "leave" | "correction" | "profile" | "request" | "billing" | "notice" | "payroll" | "task" | "project" | "inventory" | "expense" | "info";
  readBy: string[];
}
