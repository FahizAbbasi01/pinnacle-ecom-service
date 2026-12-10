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
import { addDays, dateRange, hm, parseYmd, ymd } from "@/lib/dates";
import { OFFICE_POLICY } from "@/lib/policy";
import { useRole } from "./role-context";

const KEY = "pinnacle.hr.v1";

type State = {
  seededThrough: string; // last date punches were generated for
  employees: EmployeeProfile[];
  punches: Punch[];
  leaves: LeaveRequest[];
  corrections: CorrectionRequest[];
  profileChanges: ProfileChangeRequest[];
  holidays: Holiday[];
};

export type Decision = "approve" | "reject" | "forward";

type Ctx = State & {
  ready: boolean;
  today: string;
  employee: (id: string) => EmployeeProfile | undefined;
  nameOf: (id: string) => string;
  punchOf: (id: string, date: string) => Punch | undefined;
  statusOf: (id: string, date: string) => DayStatus;
  leaveUsed: (id: string, type: Exclude<LeaveType, "Short Leave">, year: number) => number;
  saveEmployee: (p: EmployeeProfile) => void;
  addEmployee: (p: Omit<EmployeeProfile, "id">) => string;
  deleteEmployee: (id: string) => void;
  addDocument: (id: string, doc: Omit<EmployeeDocument, "id">) => void;
  removeDocument: (id: string, docId: string) => void;
  verifyDocument: (id: string, docId: string, verified: boolean) => void;
  checkIn: (id: string) => void;
  checkOut: (id: string) => void;
  setPunch: (id: string, date: string, checkIn: string | undefined, checkOut: string | undefined, by: string) => void;
  applyLeave: (r: Omit<LeaveRequest, "id" | "submittedAt" | "stage">) => void;
  decideLeave: (reqId: string, d: Decision, by: string) => void;
  requestCorrection: (r: Omit<CorrectionRequest, "id" | "submittedAt" | "stage">) => void;
  decideCorrection: (reqId: string, d: Decision, by: string) => void;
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

export function HRProvider({ children }: { children: React.ReactNode }) {
  const { now } = useRole();
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (!now || state) return;
    let loaded: State | null = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) loaded = JSON.parse(raw) as State;
    } catch {}
    setState(loaded ? topUp(loaded, now) : freshState(now));
  }, [now, state]);

  useEffect(() => {
    if (!state) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  }, [state]);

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
      if (e && date < e.joiningDate) return "upcoming";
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

    const nextStage = (stage: LeaveRequest["stage"], d: Decision) =>
      d === "approve" ? "approved" : d === "reject" ? "rejected" : stage === "pending_l1" ? "pending_l2" : stage;

    return {
      ...s,
      ready: true,
      today,
      employee,
      nameOf: (id) => employee(id)?.name ?? id,
      punchOf,
      statusOf,
      leaveUsed,
      saveEmployee: (p) => update((st) => ({ ...st, employees: st.employees.map((e) => (e.id === p.id ? p : e)) })),
      addEmployee: (p) => {
        const max = Math.max(...s.employees.map((e) => Number(e.id.slice(1)) || 0));
        const id = `E${String(max + 1).padStart(2, "0")}`;
        update((st) => ({ ...st, employees: [...st.employees, { ...p, id }] }));
        return id;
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
      applyLeave: (r) => update((st) => ({ ...st, leaves: [{ ...r, id: uid("LV"), submittedAt: today, stage: "pending_l1" }, ...st.leaves] })),
      decideLeave: (reqId, d, by) => update((st) => ({
        ...st,
        leaves: st.leaves.map((l) => (l.id === reqId ? { ...l, stage: nextStage(l.stage, d), decidedBy: d === "forward" ? l.decidedBy : by } : l)),
      })),
      requestCorrection: (r) => update((st) => ({ ...st, corrections: [{ ...r, id: uid("CR"), submittedAt: today, stage: "pending_l1" }, ...st.corrections] })),
      decideCorrection: (reqId, d, by) => update((st) => {
        const c = st.corrections.find((x) => x.id === reqId);
        if (!c) return st;
        let punches = st.punches;
        if (d === "approve") {
          const p = st.punches.find((x) => x.employeeId === c.employeeId && x.date === c.date);
          punches = upsertPunch(punches, {
            employeeId: c.employeeId, date: c.date,
            checkIn: c.checkIn ?? p?.checkIn, checkOut: c.checkOut ?? p?.checkOut, editedBy: `${by} (correction ${c.id})`,
          });
        }
        return {
          ...st, punches,
          corrections: st.corrections.map((x) => (x.id === reqId ? { ...x, stage: nextStage(x.stage, d), decidedBy: d === "forward" ? x.decidedBy : by } : x)),
        };
      }),
      requestProfileChange: (r) => update((st) => ({ ...st, profileChanges: [{ ...r, id: uid("PC"), submittedAt: today, stage: "pending_l1" }, ...st.profileChanges] })),
      decideProfileChange: (reqId, d) => update((st) => {
        const r = st.profileChanges.find((x) => x.id === reqId);
        if (!r) return st;
        const field = ({ "Contact #": "phone", "WhatsApp #": "whatsapp", Email: "email", "Present Address": "presentAddress", "Emergency Contact": "emergencyContact" } as const)[r.field];
        return {
          ...st,
          employees: d === "approve" ? st.employees.map((e) => (e.id === r.employeeId ? { ...e, [field]: r.newValue } : e)) : st.employees,
          profileChanges: st.profileChanges.map((x) => (x.id === reqId ? { ...x, stage: d === "approve" ? "approved" : "rejected" } : x)),
        };
      }),
      addHoliday: (h) => update((st) => ({ ...st, holidays: [...st.holidays.filter((x) => x.date !== h.date), h].sort((a, b) => a.date.localeCompare(b.date)) })),
      removeHoliday: (date) => update((st) => ({ ...st, holidays: st.holidays.filter((h) => h.date !== date) })),
      resetSample: () => {
        try { localStorage.removeItem(KEY); } catch {}
        setState(freshState(new Date()));
      },
    };
  }, [state, now, today, update]);

  return <HRContext.Provider value={value}>{children}</HRContext.Provider>;
}

/** Returns null until the sample data has loaded in the browser. */
export function useHR(): Ctx | null {
  return useContext(HRContext);
}
