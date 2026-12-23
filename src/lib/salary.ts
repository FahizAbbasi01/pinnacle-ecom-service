/**
 * Salary estimate for one employee and one month, using the current Office Policy.
 * Used by the Office Policy page as a check before saving, and later by Payroll (Phase 5).
 */
import type { Policy } from "./office-types";
import { minutesOf, monthDays, parseYmd } from "./dates";

export interface SalaryLine { label: string; amount: number; note?: string }
export interface SalaryResult {
  basic: number;
  benefits: number;
  gross: number;
  dayRate: number;
  workingDays: number;
  deductions: SalaryLine[];
  /** Fixed deductions (same rule for everyone) */
  fixed: SalaryLine[];
  /** Miscellaneous (per employee: tax, loans, advance…) */
  misc: SalaryLine[];
  totalDeductions: number;
  net: number;
  warnings: string[];
}

export function calcSalary(args: {
  employeeId: string;
  basic: number;
  benefits?: number;
  year: number;
  month0: number;
  upTo: string; // count attendance up to this date (e.g. today)
  policy: Policy;
  holidays: string[];
  punchIn: (date: string) => string | undefined;
  punchOut?: (date: string) => string | undefined;
  status: (date: string) => string;
  /** True on a day the employee has an approved Short Leave – no late-coming or early check-out deduction then. */
  shortLeave?: (date: string) => boolean;
}): SalaryResult {
  const { policy: p, basic } = args;
  const benefits = args.benefits ?? 0;
  const gross = basic + benefits;
  const days = monthDays(args.year, args.month0);
  const isWorking = (d: string) => p.workingDays.includes(parseYmd(d).getDay()) && !args.holidays.includes(d);
  const workingDays = days.filter(isWorking).length || 1;
  const dayRate = basic / workingDays;
  const [sh, sm] = p.shiftStart.split(":").map(Number);
  const start = sh * 60 + sm;
  const [eh, em] = (p.shiftEnd || "17:30").split(":").map(Number);
  const end = eh * 60 + em;
  const fixedFine = p.fixedFine[args.employeeId];
  const grace = p.graceMinutes;

  let lateCount = 0, lateAmount = 0, halfDays = 0, absents = 0;
  let earlyCount = 0, earlyAmount = 0, earlyHalfDays = 0;
  for (const d of days) {
    if (d > args.upTo || !isWorking(d)) continue;
    const s = args.status(d);
    if (s === "absent") { absents++; continue; }
    if (s !== "late" && s !== "present") continue;

    // Late coming
    if (s === "late" && !(args.shortLeave?.(d))) {
      const ci = args.punchIn(d);
      if (ci) {
        const mins = minutesOf(ci) - start;
        lateCount++;
        if (fixedFine !== undefined) { lateAmount += fixedFine; }
        else if (p.late.halfDayAfter > 0 && mins > p.late.halfDayAfter) { halfDays++; lateAmount += dayRate * 0.5; }
        else { const slab = p.late.slabs.find((x) => mins >= x.from && mins <= x.to); if (slab) lateAmount += (slab.percent / 100) * (p.late.basis === "day" ? dayRate : basic); }
      }
    }

    // Early check-out (unauthorized). Approved short leave that day is exempt.
    const early = p.early;
    const co = args.punchOut?.(d);
    if (early && co && !(args.shortLeave?.(d))) {
      const m = end - minutesOf(co); // minutes left before the shift ends
      if (m > grace) {
        if (early.halfDayAfter > 0 && m > early.halfDayAfter) { earlyHalfDays++; earlyAmount += dayRate * 0.5; earlyCount++; }
        else { const slab = early.slabs.find((x) => m >= x.from && m <= x.to); if (slab) { earlyAmount += (slab.percent / 100) * (early.basis === "day" ? dayRate : basic); earlyCount++; } }
      }
    }
  }

  const round = (n: number) => Math.round(n);
  const deductions: SalaryLine[] = [];
  if (lateCount) deductions.push({
    label: `Late coming (${lateCount} day${lateCount > 1 ? "s" : ""})`,
    amount: round(lateAmount),
    note: fixedFine !== undefined ? `Fixed fine Rs ${fixedFine} per late` : halfDays ? `${halfDays} counted as half day` : `% of ${p.late.basis === "day" ? "day's" : "monthly"} salary`,
  });
  if (earlyCount) deductions.push({
    label: `Early check-out (${earlyCount} day${earlyCount > 1 ? "s" : ""})`,
    amount: round(earlyAmount),
    note: earlyHalfDays ? `${earlyHalfDays} counted as half day` : `% of ${p.early.basis === "day" ? "day's" : "monthly"} salary · approved short leave is exempt`,
  });
  if (absents) deductions.push({ label: `Absent (${absents} day${absents > 1 ? "s" : ""})`, amount: round(absents * p.absentDays * dayRate), note: `${p.absentDays} day's salary each` });

  const fixed: SalaryLine[] = p.retentionPercent > 0 ? [{ label: "Retention", amount: round((p.retentionPercent / 100) * gross), note: `${p.retentionPercent}% of gross` }] : [];
  const misc: SalaryLine[] = (p.misc[args.employeeId] ?? []).map((m) => ({ label: m.label, amount: round(m.amount) }));
  const totalDeductions = [...deductions, ...fixed, ...misc].reduce((s, l) => s + l.amount, 0);
  const warnings: string[] = [];
  if (totalDeductions > gross) warnings.push("Deductions are more than the salary.");
  else if (totalDeductions > gross * 0.5) warnings.push("Deductions are more than half the salary – please check.");
  return { basic, benefits, gross, dayRate, workingDays, deductions, fixed, misc, totalDeductions, net: gross - totalDeductions, warnings };
}
