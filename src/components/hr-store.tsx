"use client";

/**
 * HR STORE (sample mode)
 * ----------------------
 * Holds employee profiles, attendance punches, leaves, corrections, profile change requests and holidays.
 * Changes are saved in this browser (localStorage) so the demo keeps your edits after a reload.
 *
 * When the database is connected, each action below becomes an insert/update call and the lists are
 * loaded from the database instead of the seed. The pages only use `useHR()`, so they stay the same.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type {
  EmployeeProfile, Punch, LeaveRequest, CorrectionRequest, Holiday, ProfileChangeRequest,
  EmployeeDocument, DayStatus, LeaveType,
} from "@/lib/hr-types";
import {
  seedProfiles, seedPunches, seedHolidays, seedLeaves, seedCorrections, seedProfileChanges, seedRangeStart, isLateTime,
} from "@/lib/hr-seed";
import { addDays, dateRange, dt, hm, parseYmd, ymd } from "@/lib/dates";
import { OFFICE_POLICY, countsFrom } from "@/lib/policy";
import { useRole } from "./role-context";
import { useOffice } from "./office-store";
import { STEP_LABEL, firstStage, nextStage as stepAfter, pathFor, targetFor } from "@/lib/approvals";
import type { ApprovalStep } from "@/lib/hr-types";
import { loadStoreState, persistStoreState, resetStoreState, subscribeStoreState } from "@/lib/remote-store";

const KEY = "pinnacle.hr.v2";

type State = {
  seededThrough: string; // last date punches were generated for
  employees: EmployeeProfile[];
  punches: Punch[];
  leaves: LeaveRequest[];
  corrections: CorrectionRequest[];
  profileChanges: ProfileChangeRequest[];
  holidays: Holiday[];
};

export type Decision = "approve" | "reject";

type Ctx = State & {
  ready: boolean;
  today: string;
  employee: (id: string) => EmployeeProfile | undefined;
  nameOf: (id: string) => string;
  punchOf: (id: string, date: string) => Punch | undefined;
  statusOf: (id: string, date: string) => DayStatus;
  /** True if the employee has an approved Short Leave covering this date. */
  shortLeaveOn: (id: string, date: string) => boolean;
  /** Approved Short Leaves of one employee in a month (YYYY-MM). */
  shortLeavesIn: (id: string, month: string) => LeaveRequest[];
  leaveUsed: (id: string, type: Exclude<LeaveType, "Short Leave">, year: number) => number;
  saveEmployee: (p: EmployeeProfile) => void;
  addEmployee: (p: Omit<EmployeeProfile, "id">) => string;
  /** Add many at once (CSV import). Returns the new ids in the same order. */
  importEmployees: (list: Omit<EmployeeProfile, "id">[]) => string[];
  deleteEmployee: (id: string) => void;
  addDocument: (id: string, doc: Omit<EmployeeDocument, "id">) => void;
  removeDocument: (id: string, docId: string) => void;
  verifyDocument: (id: string, docId: string, verified: boolean) => void;
  checkIn: (id: string) => void;
  checkOut: (id: string) => void;
  setPunch: (id: string, date: string, checkIn: string | undefined, checkOut: string | undefined, by: string) => void;
  applyLeave: (r: Omit<LeaveRequest, "id" | "submittedAt" | "stage" | "path" | "trail">) => void;
  /** `byId` = employee who decides; `note` is optional (e.g. reason for rejection). */
  decideLeave: (reqId: string, d: Decision, byId: string, note?: string) => void;
  requestCorrection: (r: Omit<CorrectionRequest, "id" | "submittedAt" | "stage" | "path" | "trail">) => void;
  decideCorrection: (reqId: string, d: Decision, byId: string, note?: string) => void;
  requestProfileChange: (r: Omit<ProfileChangeRequest, "id" | "submittedAt" | "stage">) => void;
  decideProfileChange: (reqId: string, d: Decision) => void;
  addHoliday: (h: Holiday) => void;
  removeHoliday: (date: string) => void;
  resetSample: () => void;
};

const HRContext = createContext<Ctx | null>(null);

function freshState(now: Date): State {
  const employees = seedProfiles(now);
  const holidays = seedHolidays();
  const leaves = seedLeaves(now);
  const today = ymd(now);
  return {
    seededThrough: today,
    employees,
    punches: seedPunches(employees.map((e) => e.id), seedRangeStart(now), today, now, holidays, leaves),
    leaves,
    corrections: seedCorrections(now),
    profileChanges: seedProfileChanges(now),
    holidays,
  };
}

/** When the saved demo is from an earlier day, fill in sample punches for the days in between. */
function topUp(s: State, now: Date): State {
  const today = ymd(now);
  if (s.seededThrough >= today) return s;
  const from = addDays(s.seededThrough, 1);
  const ids = s.employees.filter((e) => e.filingStatus === "Active" && e.id !== "E07").map((e) => e.id);
  const extra = seedPunches(ids, from, today, now, s.holidays, s.leaves).filter((p) => p.date < today);
  return { ...s, seededThrough: today, punches: [...s.punches, ...extra] };
}

let counter = Date.now() % 100000;
const uid = (p: string) => `${p}-${++counter}`;

// Every new employee gets a fresh ID, even if two are added before the screen refreshes.
const issuedIds = new Set<string>();
function nextEmployeeId(list: { id: string }[]) {
  let max = Math.max(0, ...list.map((e) => Number(e.id.slice(1)) || 0));
  let id = "";
  do { id = `E${String(++max).padStart(2, "0")}`; } while (issuedIds.has(id) || list.some((e) => e.id === id));
  issuedIds.add(id);
  return id;
}

export function HRProvider({ children }: { children: React.ReactNode }) {
  const { now, ready, remoteMode, emptyStart, sessionId, panelOf } = useRole();
  const office = useOffice();
  const [state, setState] = useState<State | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!ready || !now) return;
    if (remoteMode && !sessionId) {
      setState(null);
      setHydrated(false);
      return;
    }
    if (hydrated) return;
    let active = true;
    (async () => {
      const loaded = await loadStoreState<State>("hr", KEY, remoteMode);
      if (!active) return;
      // Sample punches are only made up in sample mode – never on the live portal.
      setState(loaded ? (remoteMode ? loaded : topUp(loaded, now)) : remoteMode && emptyStart ? { ...freshState(now), employees: [], punches: [], leaves: [], corrections: [], profileChanges: [], holidays: [] } : freshState(now));
      setHydrated(true);
    })();
    return () => { active = false; };
  }, [ready, now, remoteMode, sessionId, hydrated]);

  useEffect(() => {
    if (!hydrated || !state || !ready) return;
    if (remoteMode && !sessionId) return;
    persistStoreState("hr", KEY, state, remoteMode, (server, sent) => setState((cur) => (cur === sent ? server : cur)));
  }, [hydrated, state, ready, remoteMode, sessionId]);

  // Pick up changes made by other people without a manual refresh.
  useEffect(() => {
    if (!hydrated || !remoteMode || !sessionId) return;
    return subscribeStoreState<State>("hr", remoteMode, (data) => setState(data));
  }, [hydrated, remoteMode, sessionId]);

  const update = useCallback((fn: (s: State) => State) => setState((s) => (s ? fn(s) : s)), []);
  const today = now ? ymd(now) : "";

  const value = useMemo<Ctx | null>(() => {
    if (!state || !now) return null;
    const s = state;
    const employee = (id: string) => s.employees.find((e) => e.id === id);
    const punchOf = (id: string, date: string) => s.punches.find((p) => p.employeeId === id && p.date === date);
    const startMin = OFFICE_POLICY.shiftStart.h * 60 + OFFICE_POLICY.shiftStart.m;

    const statusOf = (id: string, date: string): DayStatus => {
      const e = employee(id);
      if (e && date < countsFrom(e.joiningDate)) return "upcoming";
      const p = punchOf(id, date);
      if (p?.checkIn) return isLateTime(p.checkIn, startMin, OFFICE_POLICY.graceMinutes) ? "late" : "present";
      if (s.holidays.some((h) => h.date === date)) return "holiday";
      if (OFFICE_POLICY.weeklyOff.includes(parseYmd(date).getDay())) return "off";
      if (s.leaves.some((l) => l.employeeId === id && l.stage === "approved" && l.type !== "Short Leave" && l.from <= date && l.to >= date)) return "leave";
      if (date > today) return "upcoming";
      return "absent";
    };

    const leaveUsed = (id: string, type: Exclude<LeaveType, "Short Leave">, year: number) =>
      s.leaves
        .filter((l) => l.employeeId === id && l.type === type && l.stage === "approved")
        .flatMap((l) => dateRange(l.from, l.to))
        .filter((d) => parseYmd(d).getFullYear() === year && !OFFICE_POLICY.weeklyOff.includes(parseYmd(d).getDay()) && !s.holidays.some((h) => h.date === d))
        .length;

    const upsertPunch = (punches: Punch[], p: Punch) => {
      const rest = punches.filter((x) => !(x.employeeId === p.employeeId && x.date === p.date));
      return p.checkIn || p.checkOut ? [...rest, p] : rest;
    };

    const notify = (to: string, text: string, href: string, kind: "leave" | "correction" | "profile") =>
      office?.notify({ to, text, href, kind });
    const pathOf = (employeeId: string, chain: "leave" | "shortLeave" | "correction"): ApprovalStep[] => {
      const e = employee(employeeId);
      const sup = e?.supervisorId && e.supervisorId !== employeeId && employee(e.supervisorId)?.filingStatus === "Active" ? e.supervisorId : undefined;
      return pathFor(office?.policy.approvals[chain] ?? "sup_admin_sa", { hasSupervisor: !!sup, requesterPanel: panelOf(employeeId) });
    };
    const nameOf = (id: string) => employee(id)?.name ?? id;
    const fmt = (d: string) => parseYmd(d).toLocaleDateString("en-PK", { day: "numeric", month: "short" });

    return {
      ...s,
      ready: true,
      today,
      employee,
      nameOf: (id) => employee(id)?.name ?? id,
      punchOf,
      statusOf,
      shortLeavesIn: (id, month) => s.leaves.filter((l) => l.employeeId === id && l.type === "Short Leave" && l.stage === "approved" && l.from.slice(0, 7) === month).sort((a, b) => a.from.localeCompare(b.from)),
      shortLeaveOn: (id, date) => s.leaves.some((l) => l.employeeId === id && l.type === "Short Leave" && l.stage === "approved" && l.from <= date && l.to >= date),
      leaveUsed,
      saveEmployee: (p) => update((st) => ({ ...st, employees: st.employees.map((e) => (e.id === p.id ? p : e)) })),
      addEmployee: (p) => {
        const id = nextEmployeeId(s.employees);
        update((st) => ({ ...st, employees: [...st.employees, { ...p, id }] }));
        return id;
      },
      importEmployees: (list) => {
        const added = list.map((p) => ({ ...p, id: nextEmployeeId(s.employees) }));
        update((st) => ({ ...st, employees: [...st.employees, ...added] }));
        return added.map((e) => e.id);
      },
      deleteEmployee: (id) => update((st) => ({
        ...st,
        employees: st.employees.filter((e) => e.id !== id),
        punches: st.punches.filter((p) => p.employeeId !== id),
        leaves: st.leaves.filter((l) => l.employeeId !== id),
        corrections: st.corrections.filter((c) => c.employeeId !== id),
      })),
      addDocument: (id, doc) => update((st) => ({
        ...st,
        employees: st.employees.map((e) => (e.id === id ? { ...e, documents: [...e.documents, { ...doc, id: uid("D") }] } : e)),
      })),
      removeDocument: (id, docId) => update((st) => ({
        ...st,
        employees: st.employees.map((e) => (e.id === id ? { ...e, documents: e.documents.filter((d) => d.id !== docId) } : e)),
      })),
      verifyDocument: (id, docId, verified) => update((st) => ({
        ...st,
        employees: st.employees.map((e) => (e.id === id ? { ...e, documents: e.documents.map((d) => (d.id === docId ? { ...d, verified } : d)) } : e)),
      })),
      checkIn: (id) => update((st) => ({ ...st, punches: upsertPunch(st.punches, { employeeId: id, date: today, checkIn: hm(new Date()) }) })),
      checkOut: (id) => update((st) => {
        const p = st.punches.find((x) => x.employeeId === id && x.date === today);
        return p ? { ...st, punches: upsertPunch(st.punches, { ...p, checkOut: hm(new Date()) }) } : st;
      }),
      setPunch: (id, date, ci, co, by) => update((st) => ({ ...st, punches: upsertPunch(st.punches, { employeeId: id, date, checkIn: ci, checkOut: co, editedBy: by }) })),
      applyLeave: (r) => {
        const path = pathOf(r.employeeId, r.type === "Short Leave" ? "shortLeave" : "leave");
        const stage = firstStage(path);
        const id = uid("LV");
        update((st) => ({ ...st, leaves: [{ ...r, id, submittedAt: today, stage, path, trail: [] }, ...st.leaves] }));
        if (stage !== "approved") {
          notify(targetFor(stage as ApprovalStep, employee(r.employeeId) ?? {}), `${nameOf(r.employeeId)} asked for ${r.type.toLowerCase()} leave (${fmt(r.from)}). Waiting for your approval.`, "/hrm/attendance?tab=leaves", "leave");
        }
      },
      decideLeave: (reqId, d, byId, note) => {
        const l = s.leaves.find((x) => x.id === reqId);
        if (!l || l.stage === "approved" || l.stage === "rejected") return;
        const step = l.stage as ApprovalStep;
        const stage = d === "reject" ? "rejected" : stepAfter(l.path, step);
        update((st) => ({
          ...st,
          leaves: st.leaves.map((x) => (x.id === reqId ? { ...x, stage, trail: [...x.trail, { step, byId, at: dt(new Date()), decision: d === "approve" ? "approved" : "rejected", note }] } : x)),
        }));
        const what = `${l.type} leave (${fmt(l.from)})`;
        if (stage === "approved") notify(l.employeeId, `Your ${what} is approved.`, "/hrm/attendance", "leave");
        else if (stage === "rejected") notify(l.employeeId, `Your ${what} was not approved by ${nameOf(byId)}${note ? `: ${note}` : "."}`, "/hrm/attendance", "leave");
        else {
          notify(l.employeeId, `Your ${what} was approved by ${STEP_LABEL[step]} and is now with ${STEP_LABEL[stage as ApprovalStep]}.`, "/hrm/attendance", "leave");
          notify(targetFor(stage as ApprovalStep, employee(l.employeeId) ?? {}), `${nameOf(l.employeeId)}'s ${what} needs your approval.`, "/hrm/attendance?tab=leaves", "leave");
        }
      },
      requestCorrection: (r) => {
        const path = pathOf(r.employeeId, "correction");
        const stage = firstStage(path);
        update((st) => ({ ...st, corrections: [{ ...r, id: uid("CR"), submittedAt: today, stage, path, trail: [] }, ...st.corrections] }));
        if (stage !== "approved") notify(targetFor(stage as ApprovalStep, employee(r.employeeId) ?? {}), `${nameOf(r.employeeId)} asked to fix attendance for ${fmt(r.date)}.`, "/hrm/attendance?tab=corrections", "correction");
      },
      decideCorrection: (reqId, d, byId, note) => {
        const c = s.corrections.find((x) => x.id === reqId);
        if (!c || c.stage === "approved" || c.stage === "rejected") return;
        const step = c.stage as ApprovalStep;
        const stage = d === "reject" ? "rejected" : stepAfter(c.path, step);
        update((st) => {
          let punches = st.punches;
          if (stage === "approved") {
            const p = st.punches.find((x) => x.employeeId === c.employeeId && x.date === c.date);
            punches = upsertPunch(punches, {
              employeeId: c.employeeId, date: c.date,
              checkIn: c.checkIn ?? p?.checkIn, checkOut: c.checkOut ?? p?.checkOut, editedBy: `${nameOf(byId)} (correction ${c.id})`,
            });
          }
          return {
            ...st, punches,
            corrections: st.corrections.map((x) => (x.id === reqId ? { ...x, stage, trail: [...x.trail, { step, byId, at: dt(new Date()), decision: d === "approve" ? "approved" : "rejected", note }] } : x)),
          };
        });
        const what = `attendance correction for ${fmt(c.date)}`;
        if (stage === "approved") notify(c.employeeId, `Your ${what} is approved and your record is updated.`, "/hrm/attendance", "correction");
        else if (stage === "rejected") notify(c.employeeId, `Your ${what} was not approved${note ? `: ${note}` : "."}`, "/hrm/attendance", "correction");
        else notify(targetFor(stage as ApprovalStep, employee(c.employeeId) ?? {}), `${nameOf(c.employeeId)}'s ${what} needs your approval.`, "/hrm/attendance?tab=corrections", "correction");
      },
      requestProfileChange: (r) => {
        // A new Salary Bank goes straight to the Super Admin; everything else to Admin.
        const bank = r.field === "Salary Bank";
        update((st) => ({ ...st, profileChanges: [{ ...r, id: uid("PC"), submittedAt: today, stage: bank ? "pending_sa" : "pending_admin" }, ...st.profileChanges] }));
        notify(bank ? "role:superadmin" : "role:admin", `${nameOf(r.employeeId)} asked to change their ${r.field}.`, bank ? "/hrm/approvals" : "/hrm/employees", "profile");
      },
      decideProfileChange: (reqId, d) => update((st) => {
        const r = st.profileChanges.find((x) => x.id === reqId);
        if (!r) return st;
        if (r.field === "Salary Bank") {
          const [bankName = "", accountNo = "", iban = "", bankCity = ""] = r.newValue.split("|").map((x) => x.trim());
          return {
            ...st,
            employees: d === "approve" ? st.employees.map((e) => (e.id === r.employeeId ? { ...e, bankName, accountNo, iban, bankCity } : e)) : st.employees,
            profileChanges: st.profileChanges.map((x) => (x.id === reqId ? { ...x, stage: d === "approve" ? "approved" : "rejected" } : x)),
          };
        }
        const field = ({ "Contact #": "phone", "WhatsApp #": "whatsapp", Email: "email", "Present Address": "presentAddress", "Emergency Contact": "emergencyContact" } as const)[r.field];
        return {
          ...st,
          employees: d === "approve" ? st.employees.map((e) => (e.id === r.employeeId ? { ...e, [field]: r.newValue } : e)) : st.employees,
          profileChanges: st.profileChanges.map((x) => (x.id === reqId ? { ...x, stage: d === "approve" ? "approved" : "rejected" } : x)),
        };
      }),
      // (notification for profile changes is sent by the page after deciding)
      addHoliday: (h) => update((st) => ({ ...st, holidays: [...st.holidays.filter((x) => x.date !== h.date), h].sort((a, b) => a.date.localeCompare(b.date)) })),
      removeHoliday: (date) => update((st) => ({ ...st, holidays: st.holidays.filter((h) => h.date !== date) })),
      resetSample: () => {
        resetStoreState("hr", KEY, remoteMode).catch(() => {});
        setState(freshState(new Date()));
      },
    };
  }, [state, now, today, remoteMode, update, office, panelOf]);

  return <HRContext.Provider value={value}>{children}</HRContext.Provider>;
}

/** Returns null until the sample data has loaded in the browser. */
export function useHR(): Ctx | null {
  return useContext(HRContext);
}
