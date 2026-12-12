/**
 * Turns HR store records into the shapes the dashboards already use, so the dashboards show
 * live attendance, leaves and corrections from Phase 2 instead of fixed sample rows.
 */
import type { useHR } from "../hr-store";
import type { ApprovalRequest, AttendanceRecord } from "@/lib/types";
import { fmtDate, parseYmd } from "@/lib/dates";
import { getApprovals } from "@/lib/data";
import { canActOn } from "@/lib/approvals";
import type { Role } from "@/lib/roles";

type HR = NonNullable<ReturnType<typeof useHR>>;

function toDate(date: string, time?: string) {
  if (!time) return undefined;
  const d = parseYmd(date);
  const [h, m] = time.split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

export function todayAttendance(hr: HR): AttendanceRecord[] {
  return hr.employees
    .filter((e) => e.filingStatus === "Active" && e.joiningDate <= hr.today)
    .map((e) => {
      const s = hr.statusOf(e.id, hr.today);
      const p = hr.punchOf(e.id, hr.today);
      const status: AttendanceRecord["status"] = s === "late" ? "late" : s === "present" ? "present" : s === "leave" ? "leave" : "absent";
      return { employeeId: e.id, status, checkIn: toDate(hr.today, p?.checkIn), checkOut: toDate(hr.today, p?.checkOut) };
    });
}

const HR_KINDS = ["Leave", "Short Leave", "Attendance Correction"];

/** Leave and correction requests from the HR store, plus the other sample approvals (expenses, discounts…). */
export function approvalsFeed(hr: HR, now: Date, who: { id: string; panel: Role; canApprove: boolean }): ApprovalRequest[] {
  const mine = (stage: ApprovalRequest["stage"], employeeId: string) =>
    canActOn(stage as never, who, { id: employeeId, supervisorId: hr.employee(employeeId)?.supervisorId });
  const leaves: ApprovalRequest[] = hr.leaves.map((l) => ({
    id: `LV:${l.id}`,
    kind: l.type === "Short Leave" ? "Short Leave" : "Leave",
    requesterId: l.employeeId,
    detail: l.type === "Short Leave"
      ? `${l.hours}, ${fmtDate(l.from, { day: "numeric", month: "short" })}`
      : `${l.type} leave, ${fmtDate(l.from, { day: "numeric", month: "short" })}${l.to !== l.from ? ` – ${fmtDate(l.to, { day: "numeric", month: "short" })}` : ""}`,
    submittedAt: parseYmd(l.submittedAt),
    stage: l.stage,
    mine: mine(l.stage, l.employeeId),
  }));
  const corrections: ApprovalRequest[] = hr.corrections.map((c) => ({
    id: `CR:${c.id}`,
    kind: "Attendance Correction",
    requesterId: c.employeeId,
    detail: `${fmtDate(c.date, { day: "numeric", month: "short" })}: ${[c.checkIn && `in ${c.checkIn}`, c.checkOut && `out ${c.checkOut}`].filter(Boolean).join(", ")} – ${c.reason}`,
    submittedAt: parseYmd(c.submittedAt),
    stage: c.stage,
    mine: mine(c.stage, c.employeeId),
  }));
  const others = getApprovals(now).filter((a) => !HR_KINDS.includes(a.kind))
    .map((a) => ({ ...a, mine: (a.stage === "pending_l1" && who.panel === "admin") || (a.stage === "pending_l2" && who.panel === "superadmin") }));
  return [...leaves, ...corrections, ...others];
}

/** Applies a decision from a dashboard approval list. Returns false for sample-only items. */
export function decideFromFeed(hr: HR, id: string, d: "approve" | "reject" | "forward", by: string): boolean {
  const decision = d === "forward" ? "approve" : d;
  if (id.startsWith("LV:")) { hr.decideLeave(id.slice(3), decision, by); return true; }
  if (id.startsWith("CR:")) { hr.decideCorrection(id.slice(3), decision, by); return true; }
  return false;
}
