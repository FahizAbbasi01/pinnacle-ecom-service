/**
 * PAYROLL (Phase 5)
 * Monthly payroll runs and salary slips, employee dues (advances, loans) recovered
 * through payroll, benefit allowances and official HR letters.
 * Maps to tables later: payroll_runs, payroll_rows, employee_dues, due_recoveries,
 * benefits, hr_letters.
 */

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

/* ───────────── Category codes ───────────── */

export type PayCode = "BA-01" | "BE-061" | "A-031" | "B-021" | "I-041" | "F-051" | "RET" | "MISC" | "ADV";
export const CODES: Record<PayCode, { name: string; kind: "earning" | "deduction"; fixed: boolean; hint: string }> = {
  "BA-01": { name: "Basic Salary", kind: "earning", fixed: true, hint: "Fixed monthly salary from the employee profile" },
  "BE-061": { name: "Benefits", kind: "earning", fixed: true, hint: "Recurring monthly benefits" },
  "A-031": { name: "Allowances", kind: "earning", fixed: false, hint: "One-time for the month" },
  "B-021": { name: "Bonus", kind: "earning", fixed: false, hint: "One-time for the month" },
  "I-041": { name: "Incentive", kind: "earning", fixed: false, hint: "Performance / target – one-time" },
  "F-051": { name: "Fines", kind: "deduction", fixed: false, hint: "Disciplinary or attendance fines" },
  RET: { name: "Retention", kind: "deduction", fixed: true, hint: "% of gross salary" },
  MISC: { name: "Miscellaneous", kind: "deduction", fixed: true, hint: "Fixed amount or % – set by Super Admin" },
  ADV: { name: "Advances / Loans", kind: "deduction", fixed: true, hint: "Monthly instalment" },
};
/** Codes that can be added one-time for a month. */
export type ItemCode = "A-031" | "B-021" | "I-041" | "F-051";
export const ITEM_CODES: ItemCode[] = ["A-031", "B-021", "I-041", "F-051"];

export interface PayLine { code: PayCode; label: string; amount: number; note?: string }

/** One-time earning or fine for one employee in one month. */
export interface PayItem { id: string; month: string; employeeId: string; code: ItemCode; label: string; amount: number; byId: string; at: string }

/** Standing rules per employee. Retention % can be changed by payroll makers; Miscellaneous only by the Super Admin. */
export interface EmpRule {
  employeeId: string;
  retentionPercent?: number;
  misc?: { mode: "percent" | "fixed"; value: number; label: string };
}

export const DEFAULT_RETENTION = 15;

export interface PayRow {
  employeeId: string;
  name: string;
  designation: string;
  department: string;
  earnings: PayLine[];
  deductions: PayLine[];
  gross: number;
  totalDeductions: number;
  net: number;
  retentionPercent: number;
  days: { working: number; present: number; late: number; absent: number; leave: number };
  /** Approved short leaves in this month (shown on the payslip). */
  shortLeave?: { count: number; allowed: number; items: { date: string; hours: string }[] };
  bank: { name: string; account: string; iban: string };
  warnings: string[];
}

export type SalaryStatus = "creation" | "correction" | "disbursed" | "delay" | "hold" | "freeze";
export const SALARY_STATUS: Record<SalaryStatus, { label: string; color: "blue" | "amber" | "green" | "red" | "gray" | "navy" }> = {
  creation: { label: "Salary Creation in Process", color: "blue" },
  correction: { label: "Salary Correction in Process", color: "amber" },
  disbursed: { label: "Salary Disbursed", color: "green" },
  delay: { label: "Salary Disbursement Delay", color: "amber" },
  hold: { label: "Salary On Hold", color: "red" },
  freeze: { label: "Salary Freeze", color: "navy" },
};
export const APPEALABLE: SalaryStatus[] = ["hold", "freeze"];

export interface EmpPay {
  /** Frozen salary once the Super Admin approves (visible to the employee). */
  approved?: { row: PayRow; by: string; at: string };
  /** Retention % for this month only (else the employee rule). */
  retentionPercent?: number;
  status: SalaryStatus;
  statusBy?: string;
  statusAt?: string;
  disbursed?: { by: string; at: string; date: string };
  corrections: { by: string; at: string; oldNet: number; newNet: number; note: string }[];
  appeals: { at: string; requestId: string; text: string }[];
}

export interface PayrollRun {
  month: string; // YYYY-MM
  /** Made by the automatic job on the 10th, or by a person. */
  auto: boolean;
  createdBy: string;
  createdAt: string;
  emp: Record<string, EmpPay>;
}

export const newEmpPay = (): EmpPay => ({ status: "creation", corrections: [], appeals: [] });

export type LetterType = "Offer" | "Warning" | "Fine" | "Promotion" | "Termination" | "Other";
export const LETTER_TYPES: LetterType[] = ["Offer", "Warning", "Fine", "Promotion", "Termination", "Other"];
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
