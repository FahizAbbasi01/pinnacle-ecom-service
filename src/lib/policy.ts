/**
 * Office policy and SLA rules.
 * OFFICE_POLICY holds the values in use right now; the Office Policy page (Super Admin) changes them
 * through applyPolicy(), so every screen follows the office's own rules.
 */
import type { Policy } from "./office-types";

export const OFFICE_POLICY = {
  shiftStart: { h: 9, m: 0 },
  shiftEnd: { h: 17, m: 30 },
  graceMinutes: 15,
  /** 0 = Sunday. Working days are Monday to Saturday. */
  weeklyOff: [0],
  payrollDay: 10,
  /** First day attendance and payroll count (go-live). Empty = no limit. */
  startDate: "",
  /**
   * Yearly leave entitlement. The requirements don't fix these numbers, so these are
   * placeholders until the Super Admin sets them in Office Policy.
   */
  leaveEntitlement: { Casual: 10, Sick: 8, Annual: 14 } as Record<"Casual" | "Sick" | "Annual", number>,
};

/** Copies the saved Office Policy into OFFICE_POLICY. */
export function applyPolicy(p: Policy) {
  const [sh, sm] = p.shiftStart.split(":").map(Number);
  const [eh, em] = p.shiftEnd.split(":").map(Number);
  OFFICE_POLICY.shiftStart = { h: sh, m: sm };
  OFFICE_POLICY.shiftEnd = { h: eh, m: em };
  OFFICE_POLICY.graceMinutes = p.graceMinutes;
  OFFICE_POLICY.weeklyOff = [0, 1, 2, 3, 4, 5, 6].filter((d) => !p.workingDays.includes(d));
  OFFICE_POLICY.payrollDay = p.payrollDay;
  OFFICE_POLICY.startDate = p.startDate || "";
  OFFICE_POLICY.leaveEntitlement = { Casual: p.leave.Casual, Sick: p.leave.Sick, Annual: p.leave.Annual };
}

export type Priority = "very_high" | "high" | "medium" | "low";

export const SLA: Record<Priority, { label: string; hours?: number; workingDays?: number; range: string }> = {
  very_high: { label: "Very High", hours: 2, range: "2 hours" },
  high: { label: "High", workingDays: 2, range: "1–2 working days" },
  medium: { label: "Medium", workingDays: 4, range: "2–4 working days" },
  low: { label: "Low", workingDays: 7, range: "5–7 working days" },
};

function isWorkingDay(d: Date) {
  return !OFFICE_POLICY.weeklyOff.includes(d.getDay());
}

/** Due date for a ticket, using the upper bound of each SLA range and skipping Sundays. */
export type SlaRule = { hours?: number; workingDays?: number };

export function slaDue(created: Date, priority: Priority, rules: Record<Priority, SlaRule> = SLA): Date {
  const rule = rules[priority];
  if (rule.hours) return new Date(created.getTime() + rule.hours * 3600_000);
  const due = new Date(created);
  let left = rule.workingDays ?? 0;
  while (left > 0) {
    due.setDate(due.getDate() + 1);
    if (isWorkingDay(due)) left--;
  }
  return due;
}

export function isLate(checkIn: Date): boolean {
  const limit = new Date(checkIn);
  limit.setHours(OFFICE_POLICY.shiftStart.h, OFFICE_POLICY.shiftStart.m + OFFICE_POLICY.graceMinutes, 0, 0);
  return checkIn > limit;
}

export function nextPayrollDate(from: Date): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), OFFICE_POLICY.payrollDay);
  if (from.getDate() > OFFICE_POLICY.payrollDay) d.setMonth(d.getMonth() + 1);
  return d;
}

/** "9:00 AM – 5:30 PM, Mon–Sat" from the current Office Policy. */
export function shiftText(): string {
  const t = ({ h, m }: { h: number; m: number }) => `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const work = [1, 2, 3, 4, 5, 6, 0].filter((d) => !OFFICE_POLICY.weeklyOff.includes(d));
  const days = work.length ? `${names[work[0]]}–${names[work[work.length - 1]]}` : "";
  return `${t(OFFICE_POLICY.shiftStart)} – ${t(OFFICE_POLICY.shiftEnd)}${days ? `, ${days}` : ""}`;
}

/** An employee's attendance counts from the later of their joining date and the portal start date. */
export const countsFrom = (joiningDate: string) => (joiningDate > OFFICE_POLICY.startDate ? joiningDate : OFFICE_POLICY.startDate);
/** The first salary month (the month of the start date). Earlier months are never created or shown. */
export const firstPayMonth = () => OFFICE_POLICY.startDate.slice(0, 7);
