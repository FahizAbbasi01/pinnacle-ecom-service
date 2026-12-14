"use client";

/**
 * PAYROLL STORE (sample mode)
 * Payroll runs, salary slips, employee dues, benefits and HR letters.
 * Saved in this browser until the database is connected.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  benefitApplies, dueLeft, lastDay, monthLabel, prevMonth, SA_ONLY,
  type Adjustment, type Benefit, type EmployeeDue, type HRLetter, type PayRow, type PayrollRun,
} from "@/lib/payroll-types";
import { calcSalary, type SalaryLine } from "@/lib/salary";
import { dt, monthDays, ymd } from "@/lib/dates";
import { pkr } from "@/lib/format";
import { useRole } from "./role-context";
import { useHR } from "./hr-store";
import { useOffice } from "./office-store";

const KEY = "pinnacle.payroll.v1";

type State = { runs: PayrollRun[]; dues: EmployeeDue[]; benefits: Benefit[]; letters: HRLetter[]; seq: { LT: number } };

function seed(now: Date): State {
  const month = ymd(now).slice(0, 7);
  const last = prevMonth(month);
  const at = dt(now);
  const dues: EmployeeDue[] = [
    { id: "DU1", employeeId: "E09", kind: "Advance salary", amount: 20000, monthly: 5000, startMonth: last, note: "Approved in request RQ-098", createdById: "E06", createdAt: at, recovered: [] },
    { id: "DU2", employeeId: "E13", kind: "Loan", amount: 30000, monthly: 3000, startMonth: last, note: "Motorbike repair loan", createdById: "E06", createdAt: at, recovered: [] },
  ];
  const benefits: Benefit[] = [
    { id: "BN1", employeeId: "E03", type: "Traveling", label: "Fuel allowance", monthly: 8000, fromMonth: last, active: true, createdById: "E01", createdAt: at },
    { id: "BN2", employeeId: "E02", type: "Residence", label: "House rent allowance", monthly: 15000, fromMonth: last, active: true, createdById: "E01", createdAt: at },
    { id: "BN3", employeeId: "E07", type: "Health Care", label: "Medical allowance", monthly: 3000, fromMonth: last, active: true, createdById: "E20", createdAt: at },
  ];
  const letters: HRLetter[] = [
    {
      id: "L1", number: "HR-0001", type: "Warning", employeeId: "E05", date: `${month}-02`, subject: "Warning – repeated late coming",
      body: "This letter is to formally warn you about coming late to the office repeatedly during the last month, in spite of verbal reminders.\n\nYou are expected to report on time (9:00 AM) every working day. Any further late coming may lead to stricter action, including fines as per the office policy.\n\nPlease treat this matter seriously.",
      status: "issued", createdById: "E02", createdAt: `${month}-02 11:00`, issuedBy: "E02", issuedAt: `${month}-02 11:00`,
    },
    {
      id: "L2", number: "HR-0002", type: "Promotion", employeeId: "E07", date: ymd(now), subject: "Promotion – Senior Sales Officer",
      body: "We are pleased to inform you that, in recognition of your performance, you have been promoted to the position of Senior Sales Officer.\n\nYour new responsibilities and revised salary will be effective from the date mentioned below. We look forward to your continued contribution.",
      newDesignation: "Senior Sales Officer", newSalary: 90000, effective: `${month}-01`,
      status: "pending_sa", createdById: "E02", createdAt: dt(now),
    },
  ];
  const runs: PayrollRun[] = [{ month: last, status: "pending", adjustments: { E07: { bonus: 5000, other: 0, note: "Top sales bonus" } }, rows: [], preparedBy: "E06", preparedAt: at, sentBy: "E06", sentAt: at }];
  return { runs, dues, benefits, letters, seq: { LT: 3 } };
}

export type LetterDraft = Omit<HRLetter, "id" | "number" | "status" | "createdAt" | "issuedBy" | "issuedAt" | "rejectNote">;

type Ctx = State & {
  run: (month: string) => PayrollRun | undefined;
  /** Live rows for a month (frozen rows if already published). */
  rowsFor: (month: string) => PayRow[];
  rowFor: (month: string, employeeId: string) => PayRow | undefined;
  startRun: (month: string, by: string) => void;
  setAdjustment: (month: string, employeeId: string, a: Adjustment) => void;
  sendRun: (month: string, by: string) => void;
  publishRun: (month: string, by: string) => void;
  addDue: (d: Omit<EmployeeDue, "id" | "createdAt" | "recovered">) => void;
  recordCash: (id: string, amount: number, by: string) => void;
  writeOff: (id: string, reason: string, by: string) => void;
  saveBenefit: (b: Omit<Benefit, "createdAt"> & { createdAt?: string }) => void;
  createLetter: (d: LetterDraft, byIsSA: boolean) => string;
  decideLetter: (id: string, approve: boolean, by: string, patch?: Partial<HRLetter>, note?: string) => void;
  reset: () => void;
};

const PayrollContext = createContext<Ctx | null>(null);

export function PayrollProvider({ children }: { children: React.ReactNode }) {
  const role = useRole();
  const hr = useHR();
  const office = useOffice();
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (!role.now || state) return;
    let s: State | null = null;
    try { const raw = localStorage.getItem(KEY); if (raw) s = JSON.parse(raw); } catch {}
    setState(s ?? seed(role.now));
  }, [role.now, state]);

  useEffect(() => {
    if (!state) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  }, [state]);

  const update = useCallback((fn: (s: State) => State) => setState((s) => (s ? fn(s) : s)), []);

  const value = useMemo<Ctx | null>(() => {
    if (!state || !hr || !office) return null;
    const s = state;
    const today = hr.today;
    const notify = (to: string, text: string, href: string) => office.notify({ to, text, href, kind: "payroll" });

    const compute = (month: string, adj: Record<string, Adjustment>): PayRow[] => {
      const [y, m] = month.split("-").map(Number);
      const end = lastDay(month);
      const upTo = end < today ? end : today;
      const holidays = hr.holidays.map((h) => h.date);
      return hr.employees
        .filter((e) => e.filingStatus === "Active" && e.joiningDate <= end)
        .map((e) => {
          // A promotion that starts after this month: use the salary from before it.
          const later = s.letters.filter((l) => l.type === "Promotion" && l.status === "issued" && l.employeeId === e.id && l.oldSalary && (l.effective ?? "") > end)
            .sort((x, z) => (x.effective ?? "").localeCompare(z.effective ?? ""))[0];
          const basic = later?.oldSalary ?? e.basicSalary;
          const sal = calcSalary({
            employeeId: e.id, basic, year: y, month0: m - 1, upTo, policy: office.policy, holidays,
            punchIn: (d) => hr.punchOf(e.id, d)?.checkIn, status: (d) => hr.statusOf(e.id, d),
          });
          const days = { working: sal.workingDays, present: 0, late: 0, absent: 0, leave: 0 };
          for (const d of monthDays(y, m - 1)) {
            if (d > upTo) break;
            const st = hr.statusOf(e.id, d);
            if (st === "present") days.present++;
            else if (st === "late") { days.present++; days.late++; }
            else if (st === "absent") days.absent++;
            else if (st === "leave") days.leave++;
          }
          const a = adj[e.id] ?? { bonus: 0, other: 0, note: "" };
          const allowances: SalaryLine[] = s.benefits.filter((b) => b.employeeId === e.id && benefitApplies(b, month)).map((b) => ({ label: b.label || b.type, amount: b.monthly, note: b.type }));
          const fines: SalaryLine[] = s.letters.filter((l) => l.type === "Fine" && l.status === "issued" && l.employeeId === e.id && l.month === month && l.amount)
            .map((l) => ({ label: `Fine (${l.number})`, amount: l.amount!, note: l.subject }));
          const dues: SalaryLine[] = s.dues.filter((d) => d.employeeId === e.id && d.startMonth <= month && !d.writtenOff && !d.recovered.some((r) => r.month === month))
            .map((d) => ({ label: `${d.kind} recovery`, amount: Math.min(d.monthly, dueLeft(d)), note: d.id }))
            .filter((l) => l.amount > 0);
          const misc = [...sal.misc, ...dues, ...(a.other ? [{ label: a.note || "Other deduction", amount: a.other }] : [])];
          const gross = basic + allowances.reduce((t, l) => t + l.amount, 0) + (a.bonus || 0);
          const totalDeductions = [...sal.deductions, ...sal.fixed, ...fines, ...misc].reduce((t, l) => t + l.amount, 0);
          const warnings = [...sal.warnings];
          if (!e.iban) warnings.push("No IBAN – add bank details before transfer.");
          if (totalDeductions > gross) warnings.push("Deductions are more than the salary.");
          return {
            employeeId: e.id, name: e.name, designation: e.designation, department: e.department, basic,
            allowances, bonus: a.bonus || 0, gross, attendance: sal.deductions, retention: sal.fixed, fines, misc,
            totalDeductions, net: Math.max(0, gross - totalDeductions), days,
            bank: { name: e.bankName, account: e.accountNo, iban: e.iban }, warnings,
          };
        });
    };
    const find = (month: string) => s.runs.find((r) => r.month === month);
    const rowsFor = (month: string) => {
      const r = find(month);
      return r?.status === "published" ? r.rows : compute(month, r?.adjustments ?? {});
    };
    const patchRun = (month: string, fn: (r: PayrollRun) => PayrollRun) => update((st) => ({ ...st, runs: st.runs.map((r) => (r.month === month ? fn(r) : r)) }));
    const issueEffects = (l: HRLetter, by: string) => {
      const e = hr.employee(l.employeeId);
      if (!e) return;
      if (l.type === "Promotion") hr.saveEmployee({ ...e, designation: l.newDesignation || e.designation, basicSalary: l.newSalary || e.basicSalary });
      if (l.type === "Termination") {
        hr.saveEmployee({ ...e, filingStatus: "In-Active" });
        if (l.suspendLogin) role.updateAccount(e.id, { suspended: true }, `Login suspended – termination letter ${l.number}`);
      }
      notify(l.employeeId, `${l.type} letter issued to you (${l.number}).`, `/hrm/letters/${l.id}`);
      void by;
    };

    return {
      ...s,
      run: find,
      rowsFor,
      rowFor: (month, id) => rowsFor(month).find((r) => r.employeeId === id),
      startRun: (month, by) => { if (!find(month)) update((st) => ({ ...st, runs: [...st.runs, { month, status: "draft", adjustments: {}, rows: [], preparedBy: by, preparedAt: dt(new Date()) }] })); },
      setAdjustment: (month, id, a) => patchRun(month, (r) => (r.status === "published" ? r : { ...r, adjustments: { ...r.adjustments, [id]: a } })),
      sendRun: (month, by) => {
        patchRun(month, (r) => (r.status === "draft" ? { ...r, status: "pending", sentBy: by, sentAt: dt(new Date()) } : r));
        notify("role:superadmin", `Payroll for ${monthLabel(month)} is ready for your approval.`, `/hrm/payroll?m=${month}`);
      },
      publishRun: (month, by) => {
        const r = find(month);
        if (!r || r.status === "published") return;
        const rows = compute(month, r.adjustments);
        const when = dt(new Date());
        update((st) => ({
          ...st,
          runs: st.runs.map((x) => (x.month === month ? { ...x, status: "published", rows, publishedBy: by, publishedAt: when } : x)),
          dues: st.dues.map((d) => {
            const line = rows.find((row) => row.employeeId === d.employeeId)?.misc.find((l) => l.note === d.id);
            return line ? { ...d, recovered: [...d.recovered, { month, date: ymd(new Date()), amount: line.amount, how: "payroll" as const, byId: by }] } : d;
          }),
        }));
        for (const row of rows) notify(row.employeeId, `Your salary slip for ${monthLabel(month)} is ready: ${pkr(row.net)}.`, `/hrm/payroll/slip/${row.employeeId}?m=${month}`);
        if (r.sentBy && r.sentBy !== by) notify(r.sentBy, `Payroll for ${monthLabel(month)} was approved and slips are published.`, `/hrm/payroll?m=${month}`);
      },
      addDue: (d) => {
        update((st) => ({ ...st, dues: [{ ...d, id: `DU${Date.now().toString(36)}`, createdAt: dt(new Date()), recovered: [] }, ...st.dues] }));
        notify(d.employeeId, `${d.kind} of ${pkr(d.amount)} recorded – ${pkr(d.monthly)} will be deducted each month from your salary.`, "/hrm/dues");
      },
      recordCash: (id, amount, by) => update((st) => ({ ...st, dues: st.dues.map((d) => (d.id === id ? { ...d, recovered: [...d.recovered, { date: ymd(new Date()), amount: Math.min(amount, dueLeft(d)), how: "cash" as const, byId: by }] } : d)) })),
      writeOff: (id, reason, by) => update((st) => ({ ...st, dues: st.dues.map((d) => (d.id === id ? { ...d, writtenOff: { byId: by, at: dt(new Date()), reason } } : d)) })),
      saveBenefit: (b) => update((st) => {
        const exists = st.benefits.some((x) => x.id === b.id);
        const full: Benefit = { ...b, createdAt: b.createdAt ?? dt(new Date()) };
        return { ...st, benefits: exists ? st.benefits.map((x) => (x.id === b.id ? full : x)) : [full, ...st.benefits] };
      }),
      createLetter: (d, byIsSA) => {
        const id = `L${Date.now().toString(36)}`;
        const number = `HR-${String(s.seq.LT).padStart(4, "0")}`;
        const needsSA = SA_ONLY.includes(d.type) && !byIsSA;
        const l: HRLetter = {
          ...d, id, number, status: needsSA ? "pending_sa" : "issued", createdAt: dt(new Date()),
          ...(needsSA ? {} : { issuedBy: d.createdById, issuedAt: dt(new Date()), oldSalary: d.type === "Promotion" ? hr.employee(d.employeeId)?.basicSalary : undefined }),
        };
        update((st) => ({ ...st, letters: [l, ...st.letters], seq: { LT: st.seq.LT + 1 } }));
        if (needsSA) notify("role:superadmin", `${d.type} letter for ${hr.nameOf(d.employeeId)} needs your approval.`, `/hrm/letters/${id}`);
        else issueEffects(l, d.createdById);
        return id;
      },
      decideLetter: (id, approve, by, patch, note) => {
        const l = s.letters.find((x) => x.id === id);
        if (!l || l.status !== "pending_sa") return;
        const nl: HRLetter = approve
          ? { ...l, ...patch, status: "issued", issuedBy: by, issuedAt: dt(new Date()), oldSalary: l.type === "Promotion" ? hr.employee(l.employeeId)?.basicSalary : undefined }
          : { ...l, status: "rejected", rejectNote: note };
        update((st) => ({ ...st, letters: st.letters.map((x) => (x.id === id ? nl : x)) }));
        if (approve) issueEffects(nl, by);
        else notify(l.createdById, `${l.type} letter for ${hr.nameOf(l.employeeId)} was not approved${note ? `: ${note}` : "."}`, `/hrm/letters/${id}`);
      },
      reset: () => {
        try { localStorage.removeItem(KEY); } catch {}
        setState(seed(new Date()));
      },
    };
  }, [state, hr, office, role, update]);

  return <PayrollContext.Provider value={value}>{children}</PayrollContext.Provider>;
}

export function usePayroll() {
  return useContext(PayrollContext);
}
