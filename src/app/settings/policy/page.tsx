"use client";

import { useState } from "react";
import { AlertTriangle, Lock, Plus, Save, Trash2, Calculator } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useHR } from "@/components/hr-store";
import { useOffice } from "@/components/office-store";
import { usePayroll } from "@/components/payroll-store";
import { PersonSelect } from "@/components/crm/common";
import { Button, Field, Input, Loading, Select, Tabs } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { CHAINS, type Chain, type LateSlab, type MiscItem, type Policy } from "@/lib/office-types";
import { benefitApplies } from "@/lib/payroll-types";
import { calcSalary } from "@/lib/salary";
import { fmtDt, parseYmd } from "@/lib/dates";
import { pkr } from "@/lib/format";

type Tab = "time" | "leave" | "salary" | "people" | "history";
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Checks the whole policy and returns problems by field. */
function validate(p: Policy): Record<string, string> {
  const e: Record<string, string> = {};
  const t = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!t.test(p.shiftStart)) e.shiftStart = "Enter a time";
  if (!t.test(p.shiftEnd)) e.shiftEnd = "Enter a time";
  if (!e.shiftStart && !e.shiftEnd && p.shiftEnd <= p.shiftStart) e.shiftEnd = "End time must be after start time";
  if (p.graceMinutes < 0 || p.graceMinutes > 120) e.grace = "Between 0 and 120 minutes";
  if (!p.workingDays.length) e.workingDays = "Choose at least one working day";
  const slabs = [...p.late.slabs].sort((a, b) => a.from - b.from);
  slabs.forEach((s, i) => {
    if (s.from < 1 || s.to < s.from) e.slabs = "Each row: “from” must be 1 or more and “to” must not be smaller than “from”";
    else if (s.percent < 0 || s.percent > 100) e.slabs = "Percent must be between 0 and 100";
    else if (i > 0 && s.from <= slabs[i - 1].to) e.slabs = "Rows overlap – the same minute can't be in two rows";
  });
  if (slabs.length && slabs[0].from <= p.graceMinutes) e.slabs = `The first row should start after the grace time (${p.graceMinutes} min)`;
  if (p.late.halfDayAfter < 0) e.halfDay = "Can't be negative";
  const eslabs = [...(p.early?.slabs ?? [])].sort((a, b) => a.from - b.from);
  eslabs.forEach((s, i) => {
    if (s.from < 1 || s.to < s.from) e.eslabs = "Each row: “from” must be 1 or more and “to” must not be smaller than “from”";
    else if (s.percent < 0 || s.percent > 100) e.eslabs = "Percent must be between 0 and 100";
    else if (i > 0 && s.from <= eslabs[i - 1].to) e.eslabs = "Rows overlap – the same minute can't be in two rows";
  });
  if (eslabs.length && eslabs[0].from <= p.graceMinutes) e.eslabs = `The first row should start after the grace time (${p.graceMinutes} min)`;
  if ((p.early?.halfDayAfter ?? 0) < 0) e.ehalfDay = "Can't be negative";
  if (p.absentDays < 0 || p.absentDays > 3) e.absent = "Between 0 and 3 days";
  for (const k of ["Casual", "Sick", "Annual"] as const) if (p.leave[k] < 0 || p.leave[k] > 60) e[`leave${k}`] = "0 – 60 days";
  if (p.leave.shortPerMonth < 0 || p.leave.shortPerMonth > 10) e.short = "0 – 10";
  if (p.payrollDay < 1 || p.payrollDay > 28) e.payroll = "Day 1 – 28";
  if (p.retentionPercent < 0 || p.retentionPercent > 100) e.retention = "0 – 100%";
  for (const [id, f] of Object.entries(p.fixedFine)) if (!(f >= 0)) e[`fine-${id}`] = "Enter an amount";
  for (const [id, items] of Object.entries(p.misc)) items.forEach((m) => { if (!m.label.trim() || !(m.amount >= 0)) e[`misc-${id}`] = "Every deduction needs a name and an amount"; });
  if (!p.effectiveFrom) e.effective = "Choose a date";
  return e;
}

/** Plain-language list of what changed, for the change history. */
function describeChanges(a: Policy, b: Policy, nameOf: (id: string) => string): string[] {
  const out: string[] = [];
  const ch = (label: string, x: unknown, y: unknown) => { if (JSON.stringify(x) !== JSON.stringify(y)) out.push(`${label}: ${String(x)} → ${String(y)}`); };
  ch("Start time", a.shiftStart, b.shiftStart);
  ch("End time", a.shiftEnd, b.shiftEnd);
  ch("Grace time (min)", a.graceMinutes, b.graceMinutes);
  ch("Working days", a.workingDays.map((d) => DAY_NAMES[d]).join(" "), b.workingDays.map((d) => DAY_NAMES[d]).join(" "));
  if (JSON.stringify(a.late) !== JSON.stringify(b.late)) out.push(`Late rule: ${b.late.slabs.map((s) => `${s.from}–${s.to} min ${s.percent}%`).join(", ")} of ${b.late.basis === "day" ? "day's" : "monthly"} salary; half day after ${b.late.halfDayAfter || "—"} min`);
  if (JSON.stringify(a.early) !== JSON.stringify(b.early)) out.push(`Early check-out rule: ${(b.early?.slabs ?? []).map((s) => `${s.from}–${s.to} min ${s.percent}%`).join(", ") || "—"} of ${b.early?.basis === "day" ? "day's" : "monthly"} salary; half day after ${b.early?.halfDayAfter || "—"} min`);
  ch("Absent deduction (days)", a.absentDays, b.absentDays);
  ch("Casual leave", a.leave.Casual, b.leave.Casual);
  ch("Sick leave", a.leave.Sick, b.leave.Sick);
  ch("Annual leave", a.leave.Annual, b.leave.Annual);
  ch("Short leaves per month", a.leave.shortPerMonth, b.leave.shortPerMonth);
  ch("Payroll day", a.payrollDay, b.payrollDay);
  ch("Portal start date", a.startDate, b.startDate);
  ch("Retention %", a.retentionPercent, b.retentionPercent);
  (["leave", "shortLeave", "correction"] as const).forEach((k) =>
    ch(`Approvals for ${k === "shortLeave" ? "short leave" : k}`, CHAINS.find((c) => c.value === a.approvals[k])?.label, CHAINS.find((c) => c.value === b.approvals[k])?.label));
  const ids = new Set([...Object.keys(a.fixedFine), ...Object.keys(b.fixedFine)]);
  ids.forEach((id) => {
    if (a.fixedFine[id] !== b.fixedFine[id]) out.push(`${nameOf(id)}: ${b.fixedFine[id] === undefined ? "back to % late rule" : `fixed fine Rs ${b.fixedFine[id]} per late`}`);
  });
  const mids = new Set([...Object.keys(a.misc), ...Object.keys(b.misc)]);
  mids.forEach((id) => {
    if (JSON.stringify(a.misc[id] ?? []) !== JSON.stringify(b.misc[id] ?? [])) {
      out.push(`${nameOf(id)} miscellaneous: ${(b.misc[id] ?? []).map((m) => `${m.label} Rs ${m.amount}`).join(", ") || "none"}`);
    }
  });
  if (out.length) out.unshift(`Effective from ${b.effectiveFrom}`);
  return out;
}

const num = (v: string) => (v === "" ? NaN : Number(v));

export default function PolicyPage() {
  const r = useRole();
  const hr = useHR();
  const office = useOffice();
  const payroll = usePayroll();
  const [tab, setTab] = useState<Tab>("time");
  const [draft, setDraft] = useState<Policy | null>(null);
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState("");
  const [person, setPerson] = useState("E07");
  const [preview, setPreview] = useState("E07");

  if (!hr || !office) return <Loading />;
  if (!r.can("settings/policy", 3)) {
    return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />Only the Super Admin can change the office policy.</div></Card>;
  }

  const p = draft ?? office.policy;
  const set = (patch: Partial<Policy>) => { setDraft({ ...p, ...patch }); setSaved(""); };
  const errors = tried ? validate(p) : {};
  const changes = draft ? describeChanges(office.policy, draft, hr.nameOf) : [];
  const salaryOK = r.seesSalary;
  const people = hr.employees.filter((e) => e.filingStatus === "Active").map((e) => ({ id: e.id, name: e.name }));

  const save = () => {
    setTried(true);
    const errs = validate(p);
    if (Object.keys(errs).length) return;
    if (!changes.length) return;
    office.savePolicy(p, changes);
    setDraft(null); setTried(false);
    setSaved(`Saved ${changes.length - 1} change${changes.length > 2 ? "s" : ""}. They apply from ${parseYmd(p.effectiveFrom).toLocaleDateString("en-PK", { day: "numeric", month: "long", year: "numeric" })}.`);
  };

  const slabs = p.late.slabs;
  const setSlab = (i: number, patch: Partial<LateSlab>) => set({ late: { ...p.late, slabs: slabs.map((s, j) => (j === i ? { ...s, ...patch } : s)) } });
  const eslabs = p.early?.slabs ?? [];
  const setESlab = (i: number, patch: Partial<LateSlab>) => set({ early: { ...p.early, slabs: eslabs.map((s, j) => (j === i ? { ...s, ...patch } : s)) } });
  const misc = p.misc[person] ?? [];
  const setMisc = (items: MiscItem[]) => { const m = { ...p.misc }; if (items.length) m[person] = items; else delete m[person]; set({ misc: m }); };

  // Salary preview with the draft policy
  const pe = hr.employee(preview);
  const now = r.now ?? new Date();
  const curMonth = hr.today.slice(0, 7);
  const previewBenefits = pe && payroll
    ? payroll.benefits.filter((b) => b.employeeId === pe.id && benefitApplies(b, curMonth)).reduce((s, b) => s + b.monthly, 0)
    : 0;
  const sal = pe ? calcSalary({
    employeeId: pe.id, basic: pe.basicSalary, benefits: previewBenefits, year: now.getFullYear(), month0: now.getMonth(), upTo: hr.today, policy: p,
    holidays: hr.holidays.map((h) => h.date), punchIn: (d) => hr.punchOf(pe.id, d)?.checkIn, punchOut: (d) => hr.punchOf(pe.id, d)?.checkOut, status: (d) => hr.statusOf(pe.id, d), shortLeave: (d) => hr.shortLeaveOn(pe.id, d),
  }) : null;

  return (
    <>
      <PageHeader title="Office Policy" subtitle="Timings, late rules, leave, deductions and approvals – change them any time" />

      {(draft || saved || (tried && Object.keys(errors).length > 0)) && (
        <div className={`sticky top-16 z-20 mb-4 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-[13px] shadow-sm ring-1 print:hidden ${
          tried && Object.keys(errors).length ? "bg-rose-50 text-rose-800 ring-rose-200" : draft ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-emerald-50 text-emerald-800 ring-emerald-200"}`}>
          <div className="flex-1">
            {tried && Object.keys(errors).length ? <><AlertTriangle size={14} className="mr-1 inline" /> Please fix the fields marked in red ({Object.keys(errors).length}).</>
              : draft ? <><b>{Math.max(0, changes.length - 1)} unsaved change{changes.length > 2 ? "s" : ""}.</b> {changes.slice(1, 3).join(" · ")}{changes.length > 3 ? " …" : ""}</>
              : saved}
          </div>
          {draft && <>
            <Field label="" className="!mb-0"><Input type="date" value={p.effectiveFrom} onChange={(e) => set({ effectiveFrom: e.target.value })} className="!w-40 !py-1.5" /></Field>
            <Button variant="secondary" size="sm" onClick={() => { setDraft(null); setTried(false); }}>Undo</Button>
            <Button size="sm" onClick={save}><Save size={13} /> Save changes</Button>
          </>}
        </div>
      )}

      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { id: "time", label: "Timings & late rules" },
        { id: "leave", label: "Leave & approvals" },
        ...(salaryOK ? [{ id: "salary" as Tab, label: "Salary deductions" }, { id: "people" as Tab, label: "Per-employee" }] : []),
        { id: "history", label: "Change history" },
      ]} />

      {tab === "time" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Office timings">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start time" error={errors.shiftStart}><Input type="time" value={p.shiftStart} onChange={(e) => set({ shiftStart: e.target.value })} /></Field>
              <Field label="End time" error={errors.shiftEnd}><Input type="time" value={p.shiftEnd} onChange={(e) => set({ shiftEnd: e.target.value })} /></Field>
              <Field label="Grace time (minutes)" error={errors.grace} hint="Not late within this time"><Input type="number" min={0} value={p.graceMinutes} onChange={(e) => set({ graceMinutes: num(e.target.value) })} /></Field>
              <Field label="Portal start date" hint="Attendance and payroll count from this day. Nothing earlier is shown."><Input type="date" value={p.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Field>
              <Field label="Payroll day" error={errors.payroll} hint="Salaries paid on this day"><Input type="number" min={1} max={28} value={p.payrollDay} onChange={(e) => set({ payrollDay: num(e.target.value) })} /></Field>
            </div>
            <div className="mt-4 text-xs font-semibold text-navy-700/80">Working days</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const on = p.workingDays.includes(d);
                return <button key={d} onClick={() => set({ workingDays: on ? p.workingDays.filter((x) => x !== d) : [...p.workingDays, d].sort() })}
                  className={`rounded-xl px-3.5 py-2 text-[13px] font-bold ${on ? "bg-navy-900 text-white" : "bg-white text-navy-700/60 ring-1 ring-navy-100"}`}>{DAY_NAMES[d]}</button>;
              })}
            </div>
            {errors.workingDays && <div className="mt-1 text-xs text-rose-600">{errors.workingDays}</div>}
          </Card>

          <Card title="Late coming – % deduction">
            <div className="mb-3 grid grid-cols-2 gap-3">
              <Field label="% is taken from">
                <Select value={p.late.basis} onChange={(e) => set({ late: { ...p.late, basis: e.target.value as "day" | "month" } })}
                  options={[{ value: "day", label: "One day's salary" }, { value: "month", label: "Monthly salary" }]} />
              </Field>
              <Field label="Half day if later than (min)" error={errors.halfDay} hint="0 = off"><Input type="number" min={0} value={p.late.halfDayAfter} onChange={(e) => set({ late: { ...p.late, halfDayAfter: num(e.target.value) } })} /></Field>
            </div>
            <div className="text-xs font-semibold text-navy-700/80">Minutes late after start time → deduction</div>
            <div className="mt-2 space-y-2">
              {slabs.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input type="number" min={1} value={s.from} onChange={(e) => setSlab(i, { from: num(e.target.value) })} className="!w-20" aria-label="From minutes" />
                  <span className="text-xs text-slate-500">to</span>
                  <Input type="number" min={1} value={s.to} onChange={(e) => setSlab(i, { to: num(e.target.value) })} className="!w-20" aria-label="To minutes" />
                  <span className="text-xs text-slate-500">min →</span>
                  <Input type="number" min={0} max={100} value={s.percent} onChange={(e) => setSlab(i, { percent: num(e.target.value) })} className="!w-20" aria-label="Percent" />
                  <span className="text-xs text-slate-500">%</span>
                  <button className="ml-auto text-slate-400 hover:text-rose-600" aria-label="Remove row" onClick={() => set({ late: { ...p.late, slabs: slabs.filter((_, j) => j !== i) } })}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
            {errors.slabs && <div className="mt-2 text-xs text-rose-600">{errors.slabs}</div>}
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => {
              const last = slabs[slabs.length - 1];
              const from = last ? last.to + 1 : p.graceMinutes + 1;
              set({ late: { ...p.late, slabs: [...slabs, { from, to: from + 29, percent: 0 }] } });
            }}><Plus size={13} /> Add a row</Button>
            <p className="mt-3 text-xs text-slate-500">
              Example: start 9:00, grace 15 min. Coming at 9:20 is 20 minutes late, so the row “16 to 30” applies.
              For someone who is late again and again, set a <b>fixed fine</b> instead in the Per-employee tab.
            </p>
          </Card>

          <Card title="Early check-out – % deduction">
            <p className="mb-3 text-xs text-slate-500">Deducts when someone leaves before the shift ends ({p.shiftEnd}) without an approved short leave. Works the same way as late coming.</p>
            <div className="mb-3 grid grid-cols-2 gap-3">
              <Field label="% is taken from">
                <Select value={p.early?.basis ?? "day"} onChange={(e) => set({ early: { ...p.early, basis: e.target.value as "day" | "month" } })}
                  options={[{ value: "day", label: "One day's salary" }, { value: "month", label: "Monthly salary" }]} />
              </Field>
              <Field label="Half day if earlier than (min)" error={errors.ehalfDay} hint="0 = off"><Input type="number" min={0} value={p.early?.halfDayAfter ?? 0} onChange={(e) => set({ early: { ...p.early, halfDayAfter: num(e.target.value) } })} /></Field>
            </div>
            <div className="text-xs font-semibold text-navy-700/80">Minutes left before shift end → deduction</div>
            <div className="mt-2 space-y-2">
              {eslabs.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input type="number" min={1} value={s.from} onChange={(e) => setESlab(i, { from: num(e.target.value) })} className="!w-20" aria-label="From minutes" />
                  <span className="text-xs text-slate-500">to</span>
                  <Input type="number" min={1} value={s.to} onChange={(e) => setESlab(i, { to: num(e.target.value) })} className="!w-20" aria-label="To minutes" />
                  <span className="text-xs text-slate-500">min →</span>
                  <Input type="number" min={0} max={100} value={s.percent} onChange={(e) => setESlab(i, { percent: num(e.target.value) })} className="!w-20" aria-label="Percent" />
                  <span className="text-xs text-slate-500">%</span>
                  <button className="ml-auto text-slate-400 hover:text-rose-600" aria-label="Remove row" onClick={() => set({ early: { ...p.early, slabs: eslabs.filter((_, j) => j !== i) } })}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
            {errors.eslabs && <div className="mt-2 text-xs text-rose-600">{errors.eslabs}</div>}
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => {
              const last = eslabs[eslabs.length - 1];
              const from = last ? last.to + 1 : p.graceMinutes + 1;
              set({ early: { ...p.early, slabs: [...eslabs, { from, to: from + 29, percent: 0 }] } });
            }}><Plus size={13} /> Add a row</Button>
            <p className="mt-3 text-xs text-slate-500">Example: shift ends 17:30, grace 15 min. Leaving at 17:05 is 25 minutes early, so the row “16 to 30” applies. An <b>approved Short Leave</b> for that day cancels this deduction.</p>
          </Card>

          <Card title="Absent">
            <Field label="Salary cut for each absent day (days)" error={errors.absent} hint="1 = one day's salary">
              <Input type="number" min={0} max={3} step={0.5} value={p.absentDays} onChange={(e) => set({ absentDays: num(e.target.value) })} className="!w-32" />
            </Field>
          </Card>
        </div>
      )}

      {tab === "leave" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Leave allowed each year">
            <div className="grid grid-cols-2 gap-3">
              {(["Casual", "Sick", "Annual"] as const).map((k) => (
                <Field key={k} label={`${k} leave (days)`} error={errors[`leave${k}`]}>
                  <Input type="number" min={0} value={p.leave[k]} onChange={(e) => set({ leave: { ...p.leave, [k]: num(e.target.value) } })} />
                </Field>
              ))}
              <Field label="Short leaves per month" error={errors.short}><Input type="number" min={0} value={p.leave.shortPerMonth} onChange={(e) => set({ leave: { ...p.leave, shortPerMonth: num(e.target.value) } })} /></Field>
            </div>
          </Card>
          <Card title="Who approves">
            <div className="space-y-3">
              {([["leave", "Leave (casual, sick, annual)"], ["shortLeave", "Short leave"], ["correction", "Attendance corrections"]] as const).map(([k, label]) => (
                <Field key={k} label={label}>
                  <Select value={p.approvals[k]} onChange={(e) => set({ approvals: { ...p.approvals, [k]: e.target.value as Chain } })} options={CHAINS} />
                </Field>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">People with no supervisor start at Admin. A rejection at any step ends the request. New rules apply to new requests.</p>
          </Card>
        </div>
      )}

      {tab === "salary" && salaryOK && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Fixed deduction (everyone)">
            <Field label="Retention (% of gross salary)" error={errors.retention} hint="Default for everyone – can be changed per employee in Payroll Setup">
              <Input type="number" min={0} max={100} step={0.5} value={p.retentionPercent} onChange={(e) => set({ retentionPercent: num(e.target.value) })} className="!w-32" />
            </Field>
            <p className="mt-3 text-xs text-slate-500">Miscellaneous deductions (income tax etc.) are now set per employee – as a fixed amount or % – in <a href="/hrm/payroll/setup" className="font-semibold text-brand-600">Payroll Setup</a>.</p>
          </Card>

          <Card title="Salary preview (check before saving)">
            <PersonSelect value={preview} onChange={setPreview} people={people} className="mb-3" />
            {sal && pe && (
              <div className="text-[13px]">
                <div className="flex justify-between py-1"><span>Basic salary</span><b className="tabular">{pkr(sal.basic)}</b></div>
                {sal.benefits > 0 && (
                  <>
                    <div className="flex justify-between py-1"><span>Benefits (BE-061)</span><b className="tabular">{pkr(sal.benefits)}</b></div>
                    <div className="flex justify-between border-t border-navy-50 py-1 font-semibold"><span>Gross salary</span><b className="tabular">{pkr(sal.gross)}</b></div>
                  </>
                )}
                <div className="flex justify-between py-1 text-xs text-slate-500"><span>{sal.workingDays} working days this month · day rate</span><span className="tabular">{pkr(sal.dayRate)}</span></div>
                {[["Attendance", sal.deductions], ["Fixed", sal.fixed], ["Miscellaneous", sal.misc]].map(([title, lines]) => (lines as typeof sal.misc).length > 0 && (
                  <div key={title as string} className="mt-2 border-t border-navy-50 pt-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-navy-700/60">{title as string}</div>
                    {(lines as typeof sal.misc).map((l) => (
                      <div key={l.label} className="flex justify-between py-0.5"><span>{l.label}{l.note && <span className="text-xs text-slate-400"> · {l.note}</span>}</span><span className="tabular text-rose-600">− {pkr(l.amount)}</span></div>
                    ))}
                  </div>
                ))}
                <div className="mt-2 flex justify-between border-t-2 border-navy-900 pt-2 text-sm"><b>Net pay (so far this month)</b><b className="tabular text-emerald-700">{pkr(sal.net)}</b></div>
                {sal.warnings.map((w) => <div key={w} className="mt-2 rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"><AlertTriangle size={12} className="mr-1 inline" />{w}</div>)}
                <p className="mt-2 text-xs text-slate-400"><Calculator size={11} className="mr-1 inline" />Uses the rules on this page{draft ? " including unsaved changes" : ""} and this month&apos;s attendance so far. The final run is done in Payroll.</p>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "people" && salaryOK && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Choose employee">
            <PersonSelect value={person} onChange={(v) => { setPerson(v); setPreview(v); }} people={people} />
            <div className="mt-4 text-xs font-semibold text-navy-700/80">Late coming for {hr.nameOf(person).split(" ")[0]}</div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {[false, true].map((fixed) => {
                const on = (p.fixedFine[person] !== undefined) === fixed;
                return (
                  <button key={String(fixed)} onClick={() => {
                    const f = { ...p.fixedFine };
                    if (fixed) f[person] = f[person] ?? 300; else delete f[person];
                    set({ fixedFine: f });
                  }} className={`rounded-xl px-3 py-2.5 text-left text-[13px] ring-1 ${on ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-800 ring-navy-100"}`}>
                    <b className="block">{fixed ? "Fixed fine" : "% rule"}</b>
                    <span className={`text-xs ${on ? "text-white/70" : "text-slate-500"}`}>{fixed ? "Same amount for every late" : "Office late rule"}</span>
                  </button>
                );
              })}
            </div>
            {p.fixedFine[person] !== undefined && (
              <Field label="Fine per late (Rs)" className="mt-3" error={errors[`fine-${person}`]}>
                <Input type="number" min={0} step={50} value={p.fixedFine[person]} onChange={(e) => set({ fixedFine: { ...p.fixedFine, [person]: num(e.target.value) } })} className="!w-40" />
              </Field>
            )}
            <div className="mt-5 text-xs font-semibold text-navy-700/80">Employees on a fixed fine</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {Object.entries(p.fixedFine).length === 0 ? <span className="text-xs text-slate-400">None</span>
                : Object.entries(p.fixedFine).map(([id, f]) => <button key={id} onClick={() => { setPerson(id); setPreview(id); }}><Badge color="amber">{hr.nameOf(id)} · Rs {f}</Badge></button>)}
            </div>
          </Card>

          <Card title={`Miscellaneous deductions – ${hr.nameOf(person)}`}>
            {misc.length === 0 ? <Empty>No miscellaneous deductions</Empty> : (
              <div className="space-y-2">
                {misc.map((m, i) => (
                  <div key={m.id} className="flex items-center gap-2">
                    <Input value={m.label} placeholder="e.g. Income tax" onChange={(e) => setMisc(misc.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                    <span className="text-xs text-slate-500">Rs</span>
                    <Input type="number" min={0} value={m.amount} onChange={(e) => setMisc(misc.map((x, j) => (j === i ? { ...x, amount: num(e.target.value) } : x)))} className="!w-32" />
                    <button className="text-slate-400 hover:text-rose-600" aria-label="Remove" onClick={() => setMisc(misc.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
                  </div>
                ))}
              </div>
            )}
            {errors[`misc-${person}`] && <div className="mt-2 text-xs text-rose-600">{errors[`misc-${person}`]}</div>}
            <div className="mt-3 flex flex-wrap gap-2">
              {["Income tax", "Loan instalment", "Advance salary"].map((label) => (
                <Button key={label} size="sm" variant="secondary" onClick={() => setMisc([...misc, { id: `m${Date.now()}`, label, amount: 0 }])}><Plus size={12} /> {label}</Button>
              ))}
              <Button size="sm" variant="secondary" onClick={() => setMisc([...misc, { id: `m${Date.now()}`, label: "", amount: 0 }])}><Plus size={12} /> Other</Button>
            </div>
            {sal && pe && (
              <div className="mt-4 rounded-xl bg-navy-50/70 p-3 text-[13px]">
                <div className="flex justify-between"><span>Basic</span><span className="tabular">{pkr(sal.basic)}</span></div>
                <div className="flex justify-between"><span>All deductions</span><span className="tabular text-rose-600">− {pkr(sal.totalDeductions)}</span></div>
                <div className="flex justify-between font-bold"><span>Net (so far)</span><span className="tabular">{pkr(sal.net)}</span></div>
                {sal.warnings.map((w) => <div key={w} className="mt-1 text-xs font-semibold text-rose-700">{w}</div>)}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "history" && (
        <Card title="Who changed what">
          {office.log.length === 0 ? <Empty>No changes yet</Empty> : (
            <ul className="divide-y divide-navy-50">
              {office.log.map((l, i) => (
                <li key={i} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-[13px]">
                  <span className="text-navy-900"><Badge color={l.area === "Office Policy" ? "navy" : "brand"}>{l.area}</Badge> {l.text}</span>
                  <span className="text-xs text-slate-500">{hr.nameOf(l.byId)} · {fmtDt(l.at, hr.today)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
