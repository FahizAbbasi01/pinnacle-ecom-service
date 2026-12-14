"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, BadgeCheck, Download, FileText, Lock, Pencil, Printer, Send, Users, Wallet } from "lucide-react";
import { usePayroll } from "@/components/payroll-store";
import { useRole } from "@/components/role-context";
import { useActor, downloadCsv } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { lastDay, monthLabel, prevMonth, type Adjustment, type PayRow } from "@/lib/payroll-types";
import { OFFICE_POLICY } from "@/lib/policy";
import { fmtDt, ymd } from "@/lib/dates";
import { pkr, pkrShort } from "@/lib/format";

export default function PayrollPage() {
  const p = usePayroll();
  const r = useRole();
  const { me, can, nameOf } = useActor();
  const [month, setMonth] = useState("");
  const [adj, setAdj] = useState<{ row: PayRow; a: Adjustment } | null>(null);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    // ?m=YYYY-MM opens that month; otherwise last month (paid on the 10th for the month before).
    if (!r.now || month) return;
    const q = new URLSearchParams(window.location.search).get("m");
    setMonth(q && /^\d{4}-\d{2}$/.test(q) ? q : prevMonth(ymd(r.now).slice(0, 7)));
  }, [r.now, month]);

  if (!p || !r.now || !month) return <Loading />;
  const manage = r.seesSalary && can("hrm/payroll", 2);
  const today = ymd(r.now);
  const thisMonth = today.slice(0, 7);

  if (!manage) return <MySlips />;

  const months = Array.from({ length: 6 }, (_, i) => { let m = thisMonth; for (let k = 0; k < i; k++) m = prevMonth(m); return m; });
  const run = p.run(month);
  const rows = p.rowsFor(month);
  const published = run?.status === "published";
  const isSA = r.role === "superadmin";
  const total = (f: (x: PayRow) => number) => rows.reduce((s, x) => s + f(x), 0);
  const warn = rows.filter((x) => x.warnings.length);
  const monthOpen = lastDay(month) >= today;

  return (
    <>
      <PageHeader title="Payroll & Salary Slips" subtitle={`Salaries are paid on the ${OFFICE_POLICY.payrollDay}th of every month for the month before`}
        right={<Select value={month} onChange={(e) => setMonth(e.target.value)} className="!w-48" options={months.map((m) => ({ value: m, label: monthLabel(m) }))} />} />

      <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-[13px] ring-1 print:hidden ${published ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : run?.status === "pending" ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-navy-50/70 text-navy-900 ring-navy-100"}`}>
        <span className="min-w-0 flex-1">
          {published ? <><b>Published</b> by {nameOf(run!.publishedBy!)} on {fmtDt(run!.publishedAt!)}. Employees can see their slips.</>
            : run?.status === "pending" ? <><b>Waiting for Super Admin approval</b> – sent by {nameOf(run.sentBy!)} on {fmtDt(run.sentAt!)}.</>
            : run ? <><b>Draft</b> – check the figures, add bonuses or other deductions, then send it for approval.</>
            : <><b>Not started.</b> Figures below are worked out live from attendance, the Office Policy, benefits and dues.</>}
          {monthOpen && !published && <span className="block text-xs text-amber-700">This month is not over yet – attendance is counted up to today.</span>}
        </span>
        {!run && <Button size="sm" onClick={() => p.startRun(month, me)}>Start payroll</Button>}
        {run?.status === "draft" && !isSA && <Button size="sm" onClick={() => p.sendRun(month, me)}><Send size={14} /> Send to Super Admin</Button>}
        {run && !published && isSA && <Button size="sm" onClick={() => setConfirm(true)}><BadgeCheck size={14} /> Approve & publish slips</Button>}
        <Button size="sm" variant="secondary" onClick={() => window.print()} data-keep><Printer size={14} /> Print</Button>
        <Button size="sm" variant="secondary" onClick={() => downloadCsv(`bank-transfer-${month}.csv`, ["Employee", "Bank", "Account #", "IBAN", "Net salary"], rows.map((x) => [x.name, x.bank.name, x.bank.account, x.bank.iban, x.net]))}><Download size={14} /> Bank sheet</Button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Employees" value={String(rows.length)} icon={Users} color="sky" />
        <Stat label="Gross salaries" value={pkrShort(total((x) => x.gross))} icon={Wallet} color="indigo" hint={`Incl. ${pkrShort(total((x) => x.bonus + x.allowances.reduce((s, l) => s + l.amount, 0)))} allowances & bonus`} />
        <Stat label="Deductions" value={pkrShort(total((x) => x.totalDeductions))} icon={FileText} color="rose" hint={`Retention ${pkrShort(total((x) => x.retention.reduce((s, l) => s + l.amount, 0)))}`} />
        <Stat label="Net to pay" value={pkrShort(total((x) => x.net))} icon={BadgeCheck} tone="good" hint={warn.length ? `${warn.length} need checking` : "All good"} />
      </div>

      <Card title={`${monthLabel(month)} – ${rows.length} employees`} bodyClass="p-0">
        {rows.length === 0 ? <Empty>No active employees</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-[13px]">
              <thead>
                <tr className="border-b border-navy-100 bg-navy-50/60 text-left text-[11px] uppercase tracking-wider text-navy-700/70">
                  <th className="px-4 py-2.5 font-semibold">Employee</th>
                  <th className="px-2 py-2.5 text-right font-semibold">Basic</th>
                  <th className="px-2 py-2.5 text-right font-semibold">Allowances + bonus</th>
                  <th className="px-2 py-2.5 text-right font-semibold">Late / absent</th>
                  <th className="px-2 py-2.5 text-right font-semibold">Retention</th>
                  <th className="px-2 py-2.5 text-right font-semibold">Fines + misc</th>
                  <th className="px-2 py-2.5 text-right font-semibold">Net</th>
                  <th className="px-2 py-2.5 print:hidden" />
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-50">
                {rows.map((x) => {
                  const sum = (l: { amount: number }[]) => l.reduce((s, y) => s + y.amount, 0);
                  return (
                    <tr key={x.employeeId} className={x.warnings.length ? "bg-amber-50/40" : ""}>
                      <td className="px-4 py-2.5">
                        <Link href={`/hrm/payroll/slip/${x.employeeId}?m=${month}`} className="font-semibold text-navy-900 hover:text-brand-700">{x.name}</Link>
                        <div className="text-[11px] text-slate-500">{x.designation} · {x.days.present} present · {x.days.late} late · {x.days.absent} absent</div>
                        {x.warnings.map((w) => <div key={w} className="flex items-center gap-1 text-[11px] text-amber-700"><AlertTriangle size={11} /> {w}</div>)}
                      </td>
                      <td className="tabular px-2 py-2.5 text-right">{pkr(x.basic)}</td>
                      <td className="tabular px-2 py-2.5 text-right">{sum(x.allowances) + x.bonus ? pkr(sum(x.allowances) + x.bonus) : "—"}</td>
                      <td className="tabular px-2 py-2.5 text-right text-rose-700">{sum(x.attendance) ? pkr(sum(x.attendance)) : "—"}</td>
                      <td className="tabular px-2 py-2.5 text-right">{sum(x.retention) ? pkr(sum(x.retention)) : "—"}</td>
                      <td className="tabular px-2 py-2.5 text-right">{sum(x.fines) + sum(x.misc) ? pkr(sum(x.fines) + sum(x.misc)) : "—"}</td>
                      <td className="tabular px-2 py-2.5 text-right font-bold text-navy-900">{pkr(x.net)}</td>
                      <td className="px-2 py-2.5 text-right print:hidden">
                        {run && !published && (
                          <button className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-navy-50 hover:text-brand-600" aria-label={`Adjust ${x.name}`}
                            onClick={() => setAdj({ row: x, a: run.adjustments[x.employeeId] ?? { bonus: 0, other: 0, note: "" } })}><Pencil size={14} /></button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-navy-200 font-bold">
                  <td className="px-4 py-2.5">Total</td>
                  <td className="tabular px-2 py-2.5 text-right">{pkr(total((x) => x.basic))}</td>
                  <td className="tabular px-2 py-2.5 text-right">{pkr(total((x) => x.bonus + x.allowances.reduce((s, l) => s + l.amount, 0)))}</td>
                  <td className="tabular px-2 py-2.5 text-right">{pkr(total((x) => x.attendance.reduce((s, l) => s + l.amount, 0)))}</td>
                  <td className="tabular px-2 py-2.5 text-right">{pkr(total((x) => x.retention.reduce((s, l) => s + l.amount, 0)))}</td>
                  <td className="tabular px-2 py-2.5 text-right">{pkr(total((x) => [...x.fines, ...x.misc].reduce((s, l) => s + l.amount, 0)))}</td>
                  <td className="tabular px-2 py-2.5 text-right">{pkr(total((x) => x.net))}</td>
                  <td className="print:hidden" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs text-slate-500 print:hidden">Late and absent deductions, retention and miscellaneous items come from <Link href="/settings/policy" className="text-brand-600">Office Policy</Link>. Allowances come from <Link href="/hrm/benefits" className="text-brand-600">Benefits</Link>, advances and loans from <Link href="/hrm/dues" className="text-brand-600">Recoverable Dues</Link>, fines from <Link href="/hrm/letters" className="text-brand-600">HR letters</Link>.</p>

      {adj && (
        <Modal title={`Adjust – ${adj.row.name}`} onClose={() => setAdj(null)} footer={<>
          <Button variant="secondary" onClick={() => setAdj(null)}>Cancel</Button>
          <Button disabled={adj.a.bonus < 0 || adj.a.other < 0 || (adj.a.other > 0 && !adj.a.note.trim())} onClick={() => { p.setAdjustment(month, adj.row.employeeId, { ...adj.a, note: adj.a.note.trim() }); setAdj(null); }}>Save</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Bonus / extra (Rs)"><Input type="number" min={0} value={adj.a.bonus || ""} onChange={(e) => setAdj({ ...adj, a: { ...adj.a, bonus: Number(e.target.value) } })} /></Field>
            <Field label="Other deduction (Rs)" hint="Shown under Miscellaneous"><Input type="number" min={0} value={adj.a.other || ""} onChange={(e) => setAdj({ ...adj, a: { ...adj.a, other: Number(e.target.value) } })} /></Field>
            <Field label="Reason" className="sm:col-span-2" error={adj.a.other > 0 && !adj.a.note.trim() ? "Write the reason for the deduction" : ""}><Input value={adj.a.note} onChange={(e) => setAdj({ ...adj, a: { ...adj.a, note: e.target.value } })} /></Field>
          </div>
        </Modal>
      )}

      {confirm && (
        <Modal title={`Approve payroll – ${monthLabel(month)}`} onClose={() => setConfirm(false)} footer={<>
          <Button variant="secondary" onClick={() => setConfirm(false)}>Back</Button>
          <Button onClick={() => { p.publishRun(month, me); setConfirm(false); }}>Approve & publish</Button>
        </>}>
          <div className="space-y-2 text-[13px] text-slate-700">
            <p><b>{rows.length}</b> employees · net total <b>{pkr(total((x) => x.net))}</b>.</p>
            {warn.length > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{warn.length} employee{warn.length > 1 ? "s" : ""} have a warning – check the highlighted rows first.</p>}
            <p>The figures are frozen, every employee gets their salary slip, and advance/loan instalments are marked as recovered.</p>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Employees (and anyone without salary access) see only their own published slips. */
function MySlips() {
  const p = usePayroll();
  const { me } = useActor();
  if (!p) return <Loading />;
  const mine = p.runs.filter((r) => r.status === "published" && r.rows.some((x) => x.employeeId === me)).sort((a, b) => b.month.localeCompare(a.month));
  return (
    <>
      <PageHeader title="My Salary Slips" subtitle="Your monthly salary slips appear here after payroll is approved" />
      <Card bodyClass="p-0">
        {mine.length === 0 ? <Empty><Lock className="mx-auto mb-1 text-slate-300" size={18} />No salary slips published yet</Empty> : (
          <ul className="divide-y divide-navy-50">
            {mine.map((r) => {
              const row = r.rows.find((x) => x.employeeId === me)!;
              return (
                <li key={r.month}>
                  <Link href={`/hrm/payroll/slip/${me}?m=${r.month}`} className="flex items-center gap-3 px-4 py-3 hover:bg-navy-50/50 sm:px-5">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime-100 text-lime-700"><FileText size={16} /></span>
                    <span className="min-w-0 flex-1"><span className="block text-[13px] font-semibold text-navy-900">{monthLabel(r.month)}</span><span className="text-xs text-slate-500">Published {fmtDt(r.publishedAt!)}</span></span>
                    <Badge color="green">{pkr(row.net)}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
