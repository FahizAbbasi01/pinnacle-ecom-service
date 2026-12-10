/**
 * Office policy and SLA rules from the requirements document.
 * Later these come from the Super Admin "Office Policy" settings in the database.
 */
export const OFFICE_POLICY = {
  shiftStart: { h: 9, m: 0 },
  shiftEnd: { h: 17, m: 30 },
  graceMinutes: 15,
  /** 0 = Sunday. Working days are Monday to Saturday. */
  weeklyOff: [0],
  payrollDay: 10,
  /**
   * Yearly leave entitlement. The requirements don't fix these numbers, so these are
   * placeholders until the Super Admin sets them in Office Policy.
   */
  leaveEntitlement: { Casual: 10, Sick: 8, Annual: 14 } as Record<"Casual" | "Sick" | "Annual", number>,
};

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
