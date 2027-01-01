"use client";

/**
 * PAYROLL STORE (sample mode)
 * Payroll runs, salary slips, employee dues, benefits and HR letters.
 * Saved in this browser until the database is connected.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  benefitApplies, dueLeft, lastDay, monthLabel, newEmpPay, prevMonth, SA_ONLY, SALARY_STATUS, DEFAULT_RETENTION,
  type Benefit, type EmployeeDue, type EmpPay, type EmpRule, type HRLetter, type ItemCode, type PayItem, type PayLine, type PayRow, type PayrollRun, type SalaryStatus,
} from "@/lib/payroll-types";
import { calcSalary } from "@/lib/salary";
import { firstPayMonth } from "@/lib/policy";
import { dt, monthDays, parseYmd, ymd } from "@/lib/dates";
import { pkr } from "@/lib/format";
import { useRole } from "./role-context";
import { useHR } from "./hr-store";
import { useOffice } from "./office-store";
import { useRequests } from "./requests-store";
import { loadStoreState, persistStoreState, resetStoreState, subscribeStoreState } from "@/lib/remote-store";

const KEY = "pinnacle.payroll.v3";

type State = { runs: PayrollRun[]; items: PayItem[]; rules: EmpRule[]; dues: EmployeeDue[]; benefits: Benefit[]; letters: HRLetter[]; seq: { LT: number } };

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
      status: "issued", createdById: "E02", createdAt: `${month}-02T11:00`, issuedBy: "E02", issuedAt: `${month}-02T11:00`,
    },
    {
      id: "L2", number: "HR-0002", type: "Promotion", employeeId: "E07", date: ymd(now), subject: "Promotion – Senior Sales Officer",
      body: "We are pleased to inform you that, in recognition of your performance, you have been promoted to the position of Senior Sales Officer.\n\nYour new responsibilities and revised salary will be effective from the date mentioned below. We look forward to your continued contribution.",
      newDesignation: "Senior Sales Officer", newSalary: 90000, effective: `${month}-01`,
      status: "pending_sa", createdById: "E02", createdAt: dt(now),
    },
  ];
  // Salaries for last month were made by the automatic job on the 10th and wait for approval.
  const runs: PayrollRun[] = [{ month: last, auto: true, createdBy: "system", createdAt: `${month}-10T00:05`, emp: {} }];
  const items: PayItem[] = [
    { id: "PI1", month: last, employeeId: "E07", code: "B-021", label: "Top sales bonus", amount: 5000, byId: "E06", at },
    { id: "PI2", month: last, employeeId: "E05", code: "I-041", label: "Target achieved – 12 stores", amount: 4000, byId: "E06", at },
    { id: "PI3", month: last, employeeId: "E03", code: "A-031", label: "Client visit – Faisalabad", amount: 6000, byId: "E01", at },
  ];
  const rules: EmpRule[] = [
    { employeeId: "E11", misc: { mode: "fixed", value: 10000, label: "Miscellaneous" } },
    { employeeId: "E03", misc: { mode: "percent", value: 2, label: "Miscellaneous" } },
    { employeeId: "E19", retentionPercent: 10 },
  ];
  return { runs, items, rules, dues, benefits, letters, seq: { LT: 3 } };
}

export type LetterDraft = Omit<HRLetter, "id" | "number" | "status" | "createdAt" | "issuedBy" | "issuedAt" | "rejectNote">;

type Ctx = State & {
  run: (month: string) => PayrollRun | undefined;
  /** Salaries for a month: approved (frozen) rows, others worked out live. */
  rowsFor: (month: string) => PayRow[];
  rowFor: (month: string, employeeId: string) => PayRow | undefined;
  /** Live figures (ignores approval) – used when correcting. */
  liveRow: (month: string, employeeId: string) => PayRow | undefined;
  empPay: (month: string, employeeId: string) => EmpPay | undefined;
  generate: (month: string, by: string) => void;
  addItem: (month: string, employeeIds: string[], code: ItemCode, label: string, amount: number, by: string) => void;
  updateItem: (id: string, patch: Partial<Pick<PayItem, "code" | "label" | "amount">>) => void;
  removeItem: (id: string) => void;
  setMonthRetention: (month: string, employeeId: string, pct: number | undefined) => void;
  saveRule: (r: EmpRule) => void;
  approve: (month: string, employeeIds: string[], by: string) => void;
  correct: (month: string, employeeId: string, by: string, note: string) => void;
  setStatus: (month: string, employeeIds: string[], status: SalaryStatus, by: string) => void;
  appeal: (month: string, employeeId: string, text: string) => void;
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
  const requests = useRequests();
  const [state, setState] = useState<State | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!role.ready || !role.now) return;
    if (role.remoteMode && !role.sessionId) {
      setState(null);
      setHydrated(false);
      return;
    }
    if (hydrated) return;
    let active = true;
    (async () => {
      const s = await loadStoreState<State>("payroll", KEY, role.remoteMode);
      if (!active) return;
      setState(s ?? (role.remoteMode && role.emptyStart ? { ...seed(role.now!), runs: [], items: [], rules: [], dues: [], benefits: [], letters: [], seq: { LT: 1 } } : seed(role.now!)));
      setHydrated(true);
    })();
    return () => { active = false; };
  }, [role.ready, role.now, role.remoteMode, role.sessionId, hydrated]);

  // Automatic job: from the payroll day (10th), last month's salaries are generated from the fixed rules
  // and wait for the Super Admin's approval. (With the database this also runs via Vercel Cron on /api/cron/payroll.)
  useEffect(() => {
    if (!hydrated || !state || !role.now || !office) return;
    if (role.remoteMode && !role.sessionId) return;
    // Live portal: the server's monthly job makes the run; a browser only helps if the person runs payroll.
    if (role.remoteMode && !(role.seesSalary && role.can("hrm/payroll", 2))) return;
    // A brand-new live portal has no staff yet, so there is nothing to pay.
    if (role.remoteMode && role.emptyStart && (hr?.employees.filter((e) => e.filingStatus === "Active").length ?? 0) < 2) return;
    const today = ymd(role.now);
    if (Number(today.slice(8, 10)) < office.policy.payrollDay) return;
    const month = prevMonth(today.slice(0, 7));
    // Months before the portal start date are never created.
    if (month < firstPayMonth()) return;
    if (state.runs.some((r) => r.month === month)) return;
    setState((st) => (st && !st.runs.some((r) => r.month === month) ? { ...st, runs: [...st.runs, { month, auto: true, createdBy: "system", createdAt: dt(role.now!), emp: {} }] } : st));
    office.notify({ to: "role:superadmin", text: `Salaries for ${monthLabel(month)} were generated automatically and are waiting for your approval.`, href: `/hrm/payroll?m=${month}`, kind: "payroll" });
  }, [hydrated, state, role.now, role.remoteMode, role.emptyStart, role.sessionId, office, hr]);

  // Pick up changes made by other people without a manual refresh.
  useEffect(() => {
    if (!hydrated || !role.remoteMode || !role.sessionId) return;
    return subscribeStoreState<State>("payroll", role.remoteMode, (data) => setState(data));
  }, [hydrated, role.remoteMode, role.sessionId]);

  useEffect(() => {
    if (!hydrated || !state || !role.ready) return;
    if (role.remoteMode && !role.sessionId) return;
    persistStoreState("payroll", KEY, state, role.remoteMode, (server, sent) => setState((cur) => (cur === sent ? server : cur)));
  }, [hydrated, state, role.ready, role.remoteMode, role.sessionId]);

  const update = useCallback((fn: (s: State) => State) => setState((s) => (s ? fn(s) : s)), []);

  const value = useMemo<Ctx | null>(() => {
    if (!state || !hr || !office) return null;
    const s = state;
    const today = hr.today;
    const notify = (to: string, text: string, href: string) => office.notify({ to, text, href, kind: "payroll" });

    const ruleOf = (id: string) => s.rules.find((r) => r.employeeId === id);
    const computeOne = (month: string, employeeId: string, run?: PayrollRun): PayRow | undefined => {
      const e = hr.employee(employeeId);
      if (!e) return undefined;
      const [y, m] = month.split("-").map(Number);
      const end = lastDay(month);
      const upTo = end < today ? end : today;
      const holidays = hr.holidays.map((h) => h.date);
      // A promotion that starts after this month: use the salary from before it.
      const later = s.letters.filter((l) => l.type === "Promotion" && l.status === "issued" && l.employeeId === e.id && l.oldSalary && (l.effective ?? "") > end)
        .sort((x, z) => (x.effective ?? "").localeCompare(z.effective ?? ""))[0];
      const basic = later?.oldSalary ?? e.basicSalary;
      const sal = calcSalary({
        employeeId: e.id, basic, year: y, month0: m - 1, upTo, policy: office.policy, holidays,
        punchIn: (d) => hr.punchOf(e.id, d)?.checkIn, punchOut: (d) => hr.punchOf(e.id, d)?.checkOut, status: (d) => hr.statusOf(e.id, d), shortLeave: (d) => hr.shortLeaveOn(e.id, d),
      });
      const days = { working: sal.workingDays, present: 0, late: 0, absent: 0, leave: 0 };
      const holidaySet = new Set(holidays);
      for (const d of monthDays(y, m - 1)) {
        if (d > upTo) break;
        if (!d.startsWith(month)) continue; // only days of this month
        // Only working days count (not weekly offs or holidays) so "present" can never exceed "working days".
        if (!office.policy.workingDays.includes(parseYmd(d).getDay()) || holidaySet.has(d)) continue;
        const st = hr.statusOf(e.id, d);
        if (st === "present") days.present++;
        else if (st === "late") { days.present++; days.late++; }
        else if (st === "absent") days.absent++;
        else if (st === "leave") days.leave++;
      }
      const sl = hr.shortLeavesIn(e.id, month);
      const items = s.items.filter((i) => i.month === month && i.employeeId === e.id);
      const earnings: PayLine[] = [
        { code: "BA-01", label: "Basic Salary", amount: basic },
        ...s.benefits.filter((b) => b.employeeId === e.id && benefitApplies(b, month)).map((b) => ({ code: "BE-061" as const, label: b.label || b.type, amount: b.monthly, note: b.type })),
        ...items.filter((i) => i.code !== "F-051").map((i) => ({ code: i.code, label: i.label, amount: i.amount })),
      ];
      const gross = earnings.reduce((t, l) => t + l.amount, 0);
      const rule = ruleOf(e.id);
      const pct = run?.emp[e.id]?.retentionPercent ?? rule?.retentionPercent ?? office.policy.retentionPercent ?? DEFAULT_RETENTION;
      const r0 = (n: number) => Math.round(n);
      const legacyMisc = (office.policy.misc[e.id] ?? []).reduce((t, x) => t + x.amount, 0);
      const misc = rule?.misc ? (rule.misc.mode === "percent" ? r0((gross * rule.misc.value) / 100) : r0(rule.misc.value)) : legacyMisc;
      const dues: PayLine[] = s.dues.filter((d) => d.employeeId === e.id && d.startMonth <= month && !d.writtenOff && !d.recovered.some((x) => x.month === month && x.how === "cash"))
        .map((d) => {
          const already = d.recovered.find((x) => x.month === month && x.how === "payroll")?.amount ?? 0;
          return { code: "ADV" as const, label: `${d.kind} instalment`, amount: Math.min(d.monthly, dueLeft(d) + already), note: d.id };
        })
        .filter((l) => l.amount > 0);
      const fines: PayLine[] = [
        ...sal.deductions.map((l) => ({ code: "F-051" as const, label: l.label, amount: l.amount, note: "Attendance" })),
        ...items.filter((i) => i.code === "F-051").map((i) => ({ code: "F-051" as const, label: i.label, amount: i.amount })),
        ...s.letters.filter((l) => l.type === "Fine" && l.status === "issued" && l.employeeId === e.id && l.month === month && l.amount)
          .map((l) => ({ code: "F-051" as const, label: `Fine letter ${l.number}`, amount: l.amount! })),
      ];
      const deductions: PayLine[] = [
        ...(pct > 0 ? [{ code: "RET" as const, label: "Retention", amount: r0((gross * pct) / 100), note: `${pct}% of gross` }] : []),
        ...(misc > 0 ? [{ code: "MISC" as const, label: "Miscellaneous", amount: misc }] : []),
        ...dues,
        ...fines,
      ];
      const totalDeductions = deductions.reduce((t, l) => t + l.amount, 0);
      const warnings = [...sal.warnings];
      if (!e.iban) warnings.push("No IBAN – add bank details before transfer.");
      if (totalDeductions > gross) warnings.push("Deductions are more than the salary.");
      return {
        employeeId: e.id, name: e.name, designation: e.designation, department: e.department,
        earnings, deductions, gross, totalDeductions, net: Math.max(0, gross - totalDeductions), retentionPercent: pct, days,
        shortLeave: sl.length ? { count: sl.length, allowed: office.policy.leave.shortPerMonth, items: sl.map((l) => ({ date: l.from, hours: l.hours ?? "" })) } : undefined,
        bank: { name: e.bankName, account: e.accountNo, iban: e.iban }, warnings,
      };
    };
    const find = (month: string) => s.runs.find((r) => r.month === month);
    const staffFor = (month: string) => (month < firstPayMonth() ? [] : hr.employees.filter((e) => e.filingStatus === "Active" && e.joiningDate <= lastDay(month)).map((e) => e.id));
    const rowsFor = (month: string) => {
      const r = find(month);
      const ids = new Set([...staffFor(month), ...Object.keys(r?.emp ?? {}).filter((id) => r?.emp[id].approved)]);
      return [...ids].map((id) => r?.emp[id]?.approved?.row ?? computeOne(month, id, r)).filter(Boolean) as PayRow[];
    };
    const patchEmp = (month: string, ids: string[], fn: (p: EmpPay, id: string) => EmpPay) => update((st) => ({
      ...st,
      runs: st.runs.map((r) => (r.month !== month ? r : { ...r, emp: { ...r.emp, ...Object.fromEntries(ids.map((id) => [id, fn(r.emp[id] ?? newEmpPay(), id)])) } })),
    }));
    /** Record (or update) the advance/loan instalments taken in this month's salary. */
    const syncDues = (st: State, month: string, rows: PayRow[], by: string): EmployeeDue[] => st.dues.map((d) => {
      const row = rows.find((x) => x.employeeId === d.employeeId);
      if (!row) return d;
      const line = row.deductions.find((l) => l.code === "ADV" && l.note === d.id);
      const rest = d.recovered.filter((x) => !(x.month === month && x.how === "payroll"));
      return line ? { ...d, recovered: [...rest, { month, date: ymd(new Date()), amount: line.amount, how: "payroll" as const, byId: by }] } : { ...d, recovered: rest };
    });
    const issueEffects = (l: HRLetter) => {
      const e = hr.employee(l.employeeId);
      if (!e) return;
      if (l.type === "Promotion") hr.saveEmployee({ ...e, designation: l.newDesignation || e.designation, basicSalary: l.newSalary || e.basicSalary });
      if (l.type === "Termination") {
        hr.saveEmployee({ ...e, filingStatus: "In-Active" });
        if (l.suspendLogin) role.updateAccount(e.id, { suspended: true }, `Login suspended – termination letter ${l.number}`);
      }
      notify(l.employeeId, `${l.type} letter issued to you (${l.number}).`, `/hrm/letters/${l.id}`);
    };

    return {
      ...s,
      run: find,
      rowsFor,
      rowFor: (month, id) => find(month)?.emp[id]?.approved?.row ?? computeOne(month, id, find(month)),
      liveRow: (month, id) => computeOne(month, id, find(month)),
      empPay: (month, id) => find(month)?.emp[id],
      generate: (month, by) => {
        if (find(month)) return;
        update((st) => ({ ...st, runs: [...st.runs, { month, auto: false, createdBy: by, createdAt: dt(new Date()), emp: {} }] }));
        notify("role:superadmin", `Salaries for ${monthLabel(month)} were generated by ${hr.nameOf(by)} and are waiting for your approval.`, `/hrm/payroll?m=${month}`);
      },
      addItem: (month, ids, code, label, amount, by) => update((st) => ({
        ...st,
        items: [...st.items, ...ids.map((employeeId, i) => ({ id: `PI${Date.now().toString(36)}${i}`, month, employeeId, code, label, amount, byId: by, at: dt(new Date()) }))],
      })),
      updateItem: (id, patch) => update((st) => ({
        ...st,
        items: st.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
      })),
      removeItem: (id) => update((st) => ({ ...st, items: st.items.filter((i) => i.id !== id) })),
      setMonthRetention: (month, id, pct) => patchEmp(month, [id], (p) => ({ ...p, retentionPercent: pct })),
      saveRule: (r) => update((st) => {
        const prev = st.rules.find((x) => x.employeeId === r.employeeId);
        const next = role.role === "superadmin" ? r : { ...r, misc: prev?.misc };
        return { ...st, rules: [...st.rules.filter((x) => x.employeeId !== r.employeeId), next] };
      }),
      approve: (month, ids, by) => {
        const r = find(month);
        if (!r) return;
        const rows = ids.filter((id) => !r.emp[id]?.approved).map((id) => computeOne(month, id, r)).filter(Boolean) as PayRow[];
        if (!rows.length) return;
        const at = dt(new Date());
        update((st) => ({
          ...st,
          runs: st.runs.map((x) => (x.month !== month ? x : { ...x, emp: { ...x.emp, ...Object.fromEntries(rows.map((row) => [row.employeeId, { ...(x.emp[row.employeeId] ?? newEmpPay()), approved: { row, by, at } }])) } })),
          dues: syncDues(st, month, rows, by),
        }));
        for (const row of rows) notify(row.employeeId, `Your salary slip for ${monthLabel(month)} is ready: ${pkr(row.net)}.`, `/hrm/payroll/slip/${row.employeeId}?m=${month}`);
      },
      correct: (month, id, by, note) => {
        const r = find(month);
        const old = r?.emp[id]?.approved;
        const row = computeOne(month, id, r);
        if (!r || !old || !row) return;
        const at = dt(new Date());
        update((st) => ({
          ...st,
          runs: st.runs.map((x) => (x.month !== month ? x : { ...x, emp: { ...x.emp, [id]: { ...x.emp[id], approved: { row, by: old.by, at: old.at }, corrections: [...x.emp[id].corrections, { by, at, oldNet: old.row.net, newNet: row.net, note }] } } })),
          dues: syncDues(st, month, [row], by),
        }));
        notify(id, `Your salary slip for ${monthLabel(month)} was corrected: ${pkr(old.row.net)} → ${pkr(row.net)}.`, `/hrm/payroll/slip/${id}?m=${month}`);
      },
      setStatus: (month, ids, status, by) => {
        const at = dt(new Date());
        patchEmp(month, ids, (p) => ({
          ...p, status, statusBy: by, statusAt: at,
          disbursed: status === "disbursed" ? { by, at, date: ymd(new Date()) } : p.disbursed,
        }));
        for (const id of ids) notify(id, `Salary status for ${monthLabel(month)}: ${SALARY_STATUS[status].label}.`, "/hrm/payroll");
      },
      appeal: (month, id, text) => {
        const st = find(month)?.emp[id];
        const holder = Object.values(role.accounts).find((a) => a.profileId === "admin" && !a.suspended)?.employeeId
          ?? Object.values(role.accounts).find((a) => a.profileId === "superadmin")?.employeeId ?? "E01";
        const rid = requests?.create({
          subject: `Salary appeal – ${monthLabel(month)} (${st ? SALARY_STATUS[st.status].label : ""})`,
          category: "HR, Leave & Attendance", details: text, holderId: holder, attachments: [],
        }, id);
        if (rid) patchEmp(month, [id], (p) => ({ ...p, appeals: [...p.appeals, { at: dt(new Date()), requestId: rid, text }] }));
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
        else issueEffects(l);
        return id;
      },
      decideLetter: (id, approve, by, patch, note) => {
        const l = s.letters.find((x) => x.id === id);
        if (!l || l.status !== "pending_sa") return;
        const nl: HRLetter = approve
          ? { ...l, ...patch, status: "issued", issuedBy: by, issuedAt: dt(new Date()), oldSalary: l.type === "Promotion" ? hr.employee(l.employeeId)?.basicSalary : undefined }
          : { ...l, status: "rejected", rejectNote: note };
        update((st) => ({ ...st, letters: st.letters.map((x) => (x.id === id ? nl : x)) }));
        if (approve) issueEffects(nl);
        else notify(l.createdById, `${l.type} letter for ${hr.nameOf(l.employeeId)} was not approved${note ? `: ${note}` : "."}`, `/hrm/letters/${id}`);
      },
      reset: () => {
        resetStoreState("payroll", KEY, role.remoteMode).catch(() => {});
        setState(seed(new Date()));
      },
    };
  }, [state, hr, office, role, requests, update]);

  return <PayrollContext.Provider value={value}>{children}</PayrollContext.Provider>;
}

export function usePayroll() {
  return useContext(PayrollContext);
}
