/**
 * PAYROLL (Phase 5)
 * Monthly payroll runs and salary slips, employee dues (advances, loans) recovered
 * through payroll, benefit allowances and official HR letters.
 * Maps to tables later: payroll_runs, payroll_rows, employee_dues, due_recoveries,
 * benefits, hr_letters.
 */
import type { SalaryLine } from "./salary";

export type DueKind = "Advance salary" | "Loan" | "Other";
export interface EmployeeDue {
  id: string;
  employeeId: string;
  kind: DueKind;
  amount: number;
  /** Deducted every month from this month (YYYY-MM). */
  monthly: number;
  startMonth: string;
  note: string;
  createdById: string;
  createdAt: string;
  /** Recovered through payroll or paid back by hand. */
  recovered: { month?: string; date: string; amount: number; how: "payroll" | "cash"; byId: string }[];
  writtenOff?: { byId: string; at: string; reason: string };
}

export const dueLeft = (d: EmployeeDue) => (d.writtenOff ? 0 : Math.max(0, d.amount - d.recovered.reduce((s, r) => s + r.amount, 0)));

export type BenefitType = "Health Care" | "Traveling" | "Residence" | "Other";
export const BENEFIT_TYPES: BenefitType[] = ["Health Care", "Traveling", "Residence", "Other"];
export interface Benefit {
  id: string;
  employeeId: string;
  type: BenefitType;
  label: string;
  /** Monthly allowance added to the salary slip. */
  monthly: number;
  fromMonth: string;
  toMonth?: string;
  active: boolean;
  createdById: string;
  createdAt: string;
}

export const benefitApplies = (b: Benefit, month: string) => b.active && b.fromMonth <= month && (!b.toMonth || b.toMonth >= month);

export interface PayRow {
  employeeId: string;
  name: string;
  designation: string;
  department: string;
  basic: number;
  allowances: SalaryLine[];
  bonus: number;
  gross: number;
  attendance: SalaryLine[]; // late, absent
  retention: SalaryLine[];
  fines: SalaryLine[];
  /** Shown as one "Miscellaneous" line on the slip (tax, loans, advances, other). */
  misc: SalaryLine[];
  totalDeductions: number;
  net: number;
  days: { working: number; present: number; late: number; absent: number; leave: number };
  bank: { name: string; account: string; iban: string };
  warnings: string[];
}

export type RunStatus = "draft" | "pending" | "published";
export interface Adjustment { bonus: number; other: number; note: string }
export interface PayrollRun {
  month: string; // YYYY-MM
  status: RunStatus;
  adjustments: Record<string, Adjustment>;
  /** Frozen when published. */
  rows: PayRow[];
  preparedBy: string;
  preparedAt: string;
  sentBy?: string;
  sentAt?: string;
  publishedBy?: string;
  publishedAt?: string;
}

export type LetterType = "Offer" | "Warning" | "Fine" | "Promotion" | "Termination";
export const LETTER_TYPES: LetterType[] = ["Offer", "Warning", "Fine", "Promotion", "Termination"];
/** Promotion and termination are issued only by the Super Admin. */
export const SA_ONLY: LetterType[] = ["Promotion", "Termination"];

export interface HRLetter {
  id: string;
  number: string;
  type: LetterType;
  employeeId: string;
  date: string;
  subject: string;
  body: string;
  /** Fine: amount deducted in `month`. */
  amount?: number;
  month?: string;
  /** Promotion */
  newDesignation?: string;
  newSalary?: number;
  /** Salary before the promotion (kept so earlier months still use it). */
  oldSalary?: number;
  /** Promotion / termination / offer */
  effective?: string;
  /** Termination: also suspend the portal login. */
  suspendLogin?: boolean;
  status: "pending_sa" | "issued" | "rejected";
  createdById: string;
  createdAt: string;
  issuedBy?: string;
  issuedAt?: string;
  rejectNote?: string;
}

export const monthLabel = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("en-PK", { month: "long", year: "numeric" });
export const prevMonth = (m: string) => { const [y, mo] = m.split("-").map(Number); const d = new Date(y, mo - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
export const lastDay = (m: string) => { const [y, mo] = m.split("-").map(Number); const d = new Date(y, mo, 0); return `${m}-${String(d.getDate()).padStart(2, "0")}`; };
