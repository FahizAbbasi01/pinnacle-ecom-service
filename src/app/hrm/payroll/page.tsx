"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, BadgeCheck, Download, FileText, Pencil, Printer, Settings2, Trash2, Users, Wallet, Wand2 } from "lucide-react";
import { usePayroll } from "@/components/payroll-store";
import { useOffice } from "@/components/office-store";
import { useRole } from "@/components/role-context";
import { useActor, downloadCsv } from "@/components/crm/common";
import { MySalaryCard } from "@/components/payroll/my-salary";
import { Button, Field, Input, Loading, Modal, Select, Tabs, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import {
  CODES, ITEM_CODES, SALARY_STATUS, lastDay, monthLabel, prevMonth,
  type ItemCode, type PayCode, type PayRow, type SalaryStatus,
} from "@/lib/payroll-types";
import { OFFICE_POLICY, firstPayMonth } from "@/lib/policy";
import { fmtDt, ymd } from "@/lib/dates";
import { pkr, pkrShort } from "@/lib/format";

type Tab = "salaries" | "disbursement";
const sumOf = (row: PayRow, codes: PayCode[]) => [...row.earnings, ...row.deductions].filter((l) => codes.includes(l.code)).reduce((s, l) => s + l.amount, 0);

export default function PayrollPage() {
  const p = usePayroll();
  const r = useRole();
  const { me, can, nameOf } = useActor();
  const [month, setMonth] = useState("");
  const [tab, setTab] = useState<Tab>("salaries");
  const [sel, setSel] = useState<string[]>([]);
  const [edit, setEdit] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string[] | null>(null);
  useEffect(() => {
    // ?m=YYYY-MM opens that month; otherwise last month (paid on the 10th for the month before).
    if (!r.now || month) return;
    const q = new URLSearchParams(window.location.search).get("m");
    const want = q && /^\d{4}-\d{2}$/.test(q) ? q : prevMonth(ymd(r.now).slice(0, 7));
    setMonth(want < firstPayMonth() ? firstPayMonth() : want);
  }, [r.now, month]);
  useEffect(() => setSel([]), [month]);

  if (!p || !r.now || !month) return <Loading />;
  const manage = r.seesSalary && can("hrm/payroll", 2);
  if (!manage) return (
    <>
      <PageHeader title="My Salary" subtitle="Your salary status every month, and your slip once the Super Admin approves it" />
      <MySalaryCard limit={12} />
      {!p.runs.length && <Card><Empty>No salaries yet</Empty></Card>}
    </>
  );

  const today = ymd(r.now);
  const thisMonth = today.slice(0, 7);
  // No salary history before the portal start date.
  const months = Array.from({ length: 6 }, (_, i) => { let m = thisMonth; for (let k = 0; k < i; k++) m = prevMonth(m); return m; }).filter((m) => m >= firstPayMonth());
  const run = p.run(month);
  const rows = p.rowsFor(month);
  const isSA = r.role === "superadmin";
  const canStatus = r.role === "superadmin" || r.role === "admin";
  const approvedIds = rows.filter((x) => run?.emp[x.employeeId]?.approved).map((x) => x.employeeId);
  const pendingIds = rows.filter((x) => !run?.emp[x.employeeId]?.approved).map((x) => x.employeeId);
  const total = (f: (x: PayRow) => number) => rows.reduce((s, x) => s + f(x), 0);
  const warn = rows.filter((x) => x.warnings.length);
  const monthOpen = lastDay(month) >= today;
  const allSel = sel.length > 0 && sel.length === rows.length;
  const toggle = (id: string) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);

  return (
    <>
      <PageHeader title="Payroll & Salary Slips" subtitle={`Salaries are generated automatically on the ${OFFICE_POLICY.payrollDay}th for the month before, then approved by the Super Admin`}
        right={<div className="flex gap-2">
          <Link href="/hrm/payroll/setup"><Button variant="secondary"><Settings2 size={15} /> Payroll Setup</Button></Link>
          <Select value={month} onChange={(e) => setMonth(e.target.value)} className="!w-44" options={months.map((m) => ({ value: m, label: monthLabel(m) }))} />
        </div>} />

      <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-[13px] ring-1 print:hidden ${!run ? "bg-navy-50/70 text-navy-900 ring-navy-100" : pendingIds.length ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-emerald-50 text-emerald-900 ring-emerald-200"}`}>
        <span className="min-w-0 flex-1">
          {!run ? <><b>Not generated yet.</b> Figures below are worked out live from the fixed rules, attendance and this month&apos;s items.</>
            : <><b>{approvedIds.length} of {rows.length} approved</b>{pendingIds.length ? <> · {pendingIds.length} waiting for Super Admin approval</> : " · all approved"}. Generated {run.auto ? "automatically" : `by ${nameOf(run.createdBy)}`} on {fmtDt(run.createdAt)}.</>}
          {monthOpen && <span className="block text-xs text-amber-700">This month is not over yet – attendance is counted up to today.</span>}
        </span>
        {!run && <Button size="sm" onClick={() => p.generate(month, me)}><Wand2 size={14} /> Generate salaries</Button>}
        {run && isSA && pendingIds.length > 0 && <Button size="sm" onClick={() => setConfirm(pendingIds)}><BadgeCheck size={14} /> Approve all ({pendingIds.length})</Button>}
        <Button size="sm" variant="secondary" onClick={() => window.print()} data-keep><Printer size={14} /> Print</Button>
        <Button size="sm" variant="secondary" onClick={() => downloadCsv(`bank-transfer-${month}.csv`, ["Employee", "Bank", "Account #", "IBAN", "Net salary", "Approved"], rows.map((x) => [x.name, x.bank.name, x.bank.account, x.bank.iban, x.net, run?.emp[x.employeeId]?.approved ? "Yes" : "No"]))}><Download size={14} /> Bank sheet</Button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Employees" value={String(rows.length)} icon={Users} color="sky" hint={`${approvedIds.length} approved`} />
        <Stat label="Gross salaries" value={pkrShort(total((x) => x.gross))} icon={Wallet} color="indigo" hint={`Incl. ${pkrShort(total((x) => sumOf(x, ["A-031", "B-021", "I-041", "BE-061"])))} benefits, allowances, bonus & incentive`} />
        <Stat label="Deductions" value={pkrShort(total((x) => x.totalDeductions))} icon={FileText} color="rose" hint={`Retention ${pkrShort(total((x) => sumOf(x, ["RET"])))}`} />
        <Stat label="Net to pay" value={pkrShort(total((x) => x.net))} icon={BadgeCheck} tone="good" hint={warn.length ? `${warn.length} need checking` : "All good"} />
      </div>

      <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: "salaries", label: "Salaries" }, { id: "disbursement", label: "Disbursement record" }]} />

      {sel.length > 0 && (
        <div className="sticky top-16 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-navy-900 px-4 py-2.5 text-[13px] text-white shadow-lg print:hidden">
          <b>{sel.length} selected</b>
          {isSA && run && sel.some((id) => pendingIds.includes(id)) && <Button size="sm" onClick={() => setConfirm(sel.filter((id) => pendingIds.includes(id)))}><BadgeCheck size={13} /> Approve</Button>}
          {canStatus && run && (
            <Select value="" onChange={(e) => { if (e.target.value) { p.setStatus(month, sel, e.target.value as SalaryStatus, me); setSel([]); } }} className="!w-64 !text-navy-900"
              options={[{ value: "", label: "Set salary status…" }, ...(Object.keys(SALARY_STATUS) as SalaryStatus[]).map((s) => ({ value: s, label: SALARY_STATUS[s].label }))]} />
          )}
          <button className="ml-auto text-xs text-white/70 hover:text-white" onClick={() => setSel([])}>Clear</button>
        </div>
      )}

      {tab === "salaries" && (
        <Card title={`${monthLabel(month)} – ${rows.length} employees`} bodyClass="p-0">
          {rows.length === 0 ? <Empty>No active employees</Empty> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-[13px]">
                <thead>
                  <tr className="border-b border-navy-100 bg-navy-50/60 text-left text-[10.5px] uppercase tracking-wider text-navy-700/70">
                    <th className="w-8 px-3 py-2.5 print:hidden"><input type="checkbox" aria-label="Select all" checked={allSel} onChange={() => setSel(allSel ? [] : rows.map((x) => x.employeeId))} /></th>
                    <th className="px-2 py-2.5 font-semibold">Employee</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Basic<div className="font-normal normal-case text-slate-400">BA-01</div></th>
                    <th className="px-2 py-2.5 text-right font-semibold">Benefits<div className="font-normal normal-case text-slate-400">BE-061</div></th>
                    <th className="px-2 py-2.5 text-right font-semibold">Allow. · Bonus · Inc.<div className="font-normal normal-case text-slate-400">A-031 · B-021 · I-041</div></th>
                    <th className="px-2 py-2.5 text-right font-semibold">Gross</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Retention</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Misc.</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Adv. / Loan</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Fines<div className="font-normal normal-case text-slate-400">F-051</div></th>
                    <th className="px-2 py-2.5 text-right font-semibold">Net</th>
                    <th className="px-2 py-2.5 print:hidden" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-50">
                  {rows.map((x) => {
                    const e = run?.emp[x.employeeId];
                    const v = (codes: PayCode[]) => { const n = sumOf(x, codes); return n ? pkr(n) : "—"; };
                    return (
                      <tr key={x.employeeId} className={sel.includes(x.employeeId) ? "bg-brand-50/50" : x.warnings.length ? "bg-amber-50/40" : ""}>
                        <td className="px-3 py-2.5 print:hidden"><input type="checkbox" aria-label={`Select ${x.name}`} checked={sel.includes(x.employeeId)} onChange={() => toggle(x.employeeId)} /></td>
                        <td className="px-2 py-2.5">
                          <Link href={`/hrm/payroll/slip/${x.employeeId}?m=${month}`} className="font-semibold text-navy-900 hover:text-brand-700">{x.name}</Link>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1">
                            {e?.approved ? <Badge color="green">Approved</Badge> : <Badge color="amber">Approval pending</Badge>}
                            {run && <Badge color={SALARY_STATUS[e?.status ?? "creation"].color}>{SALARY_STATUS[e?.status ?? "creation"].label.replace("Salary ", "")}</Badge>}
                            {e?.corrections.length ? <Badge color="navy">Corrected</Badge> : null}
                          </div>
                          <div className="text-[11px] text-slate-500">{x.designation} · {x.days.present} present · {x.days.late} late · {x.days.absent} absent</div>
                          {x.warnings.map((w) => <div key={w} className="flex items-center gap-1 text-[11px] text-amber-700"><AlertTriangle size={11} /> {w}</div>)}
                        </td>
                        <td className="tabular px-2 py-2.5 text-right">{v(["BA-01"])}</td>
                        <td className="tabular px-2 py-2.5 text-right">{v(["BE-061"])}</td>
                        <td className="tabular px-2 py-2.5 text-right">{v(["A-031", "B-021", "I-041"])}</td>
                        <td className="tabular px-2 py-2.5 text-right font-semibold">{pkr(x.gross)}</td>
                        <td className="tabular px-2 py-2.5 text-right">{v(["RET"])}<div className="text-[10px] text-slate-400">{x.retentionPercent}%</div></td>
                        <td className="tabular px-2 py-2.5 text-right">{v(["MISC"])}</td>
                        <td className="tabular px-2 py-2.5 text-right">{v(["ADV"])}</td>
                        <td className="tabular px-2 py-2.5 text-right text-rose-700">{v(["F-051"])}</td>
                        <td className="tabular px-2 py-2.5 text-right font-bold text-navy-900">{pkr(x.net)}</td>
                        <td className="px-2 py-2.5 text-right print:hidden">
                          <button className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-navy-50 hover:text-brand-600" aria-label={`Edit ${x.name}`} onClick={() => setEdit(x.employeeId)}><Pencil size={14} /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-navy-200 font-bold">
                    <td className="print:hidden" />
                    <td className="px-2 py-2.5">Total</td>
                    {([["BA-01"], ["BE-061"], ["A-031", "B-021", "I-041"]] as PayCode[][]).map((c) => <td key={c.join()} className="tabular px-2 py-2.5 text-right">{pkr(total((x) => sumOf(x, c)))}</td>)}
                    <td className="tabular px-2 py-2.5 text-right">{pkr(total((x) => x.gross))}</td>
                    {([["RET"], ["MISC"], ["ADV"], ["F-051"]] as PayCode[][]).map((c) => <td key={c.join()} className="tabular px-2 py-2.5 text-right">{pkr(total((x) => sumOf(x, c)))}</td>)}
                    <td className="tabular px-2 py-2.5 text-right">{pkr(total((x) => x.net))}</td>
                    <td className="print:hidden" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === "disbursement" && (
        <Card title={`Disbursement record – ${monthLabel(month)}`} action={{ label: "Export", onClick: () => downloadCsv(`disbursement-${month}.csv`, ["Employee", "Net", "Approved", "Status", "Status by", "Paid on", "Appeals"], rows.map((x) => { const e = run?.emp[x.employeeId]; return [x.name, x.net, e?.approved ? "Yes" : "No", SALARY_STATUS[e?.status ?? "creation"].label, e?.statusBy ? nameOf(e.statusBy) : "", e?.disbursed?.date ?? "", e?.appeals.length ?? 0]; })) }} bodyClass="p-0">
          {!run ? <Empty>Generate the salaries first</Empty> : (
            <ul className="divide-y divide-navy-50">
              {rows.map((x) => {
                const e = run.emp[x.employeeId];
                const st = SALARY_STATUS[e?.status ?? "creation"];
                return (
                  <li key={x.employeeId} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    {canStatus && <input type="checkbox" aria-label={`Select ${x.name}`} checked={sel.includes(x.employeeId)} onChange={() => toggle(x.employeeId)} className="print:hidden" />}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-navy-900">{x.name}</span>
                        <Badge color={st.color}>{st.label}</Badge>
                        {!e?.approved && <Badge color="gray">Not approved</Badge>}
                      </div>
                      <div className="text-xs text-slate-500">
                        {e?.disbursed ? `Paid ${fmtDt(e.disbursed.at)} by ${nameOf(e.disbursed.by)}` : e?.statusBy ? `Status by ${nameOf(e.statusBy)} · ${fmtDt(e.statusAt!)}` : "No status set yet"}
                        {e?.appeals.map((a) => <span key={a.requestId}> · <Link href={`/requests/${a.requestId}`} className="font-semibold text-rose-600">Appeal {fmtDt(a.at)}</Link></span>)}
                      </div>
                    </div>
                    <span className="tabular text-sm font-bold">{pkr(x.net)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {edit && <EditSalary month={month} employeeId={edit} onClose={() => setEdit(null)} />}

      {confirm && (
        <Modal title={`Approve salaries – ${monthLabel(month)}`} onClose={() => setConfirm(null)} footer={<>
          <Button variant="secondary" onClick={() => setConfirm(null)}>Back</Button>
          <Button onClick={() => { p.approve(month, confirm, me); setConfirm(null); setSel([]); }}>Approve {confirm.length}</Button>
        </>}>
          <div className="space-y-2 text-[13px] text-slate-700">
            <p><b>{confirm.length}</b> employee{confirm.length > 1 ? "s" : ""} · net <b>{pkr(rows.filter((x) => confirm.includes(x.employeeId)).reduce((s, x) => s + x.net, 0))}</b>.</p>
            {rows.some((x) => confirm.includes(x.employeeId) && x.warnings.length) && <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Some have a warning – check the highlighted rows first.</p>}
            <p>Each employee can then see their salary slip. If you find a mistake later, it can still be corrected.</p>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Change one employee's salary for the month: one-time items, retention %, and corrections after approval. */
function EditSalary({ month, employeeId, onClose }: { month: string; employeeId: string; onClose: () => void }) {
  const p = usePayroll()!;
  const r = useRole();
  const office = useOffice();
  const { me, nameOf } = useActor();
  const [item, setItem] = useState<{ code: ItemCode; label: string; amount: number }>({ code: "B-021", label: "", amount: 0 });
  const [editItem, setEditItem] = useState<{ id: string; code: ItemCode; label: string; amount: number } | null>(null);
  const [note, setNote] = useState("");
  const live = p.liveRow(month, employeeId);
  const e = p.empPay(month, employeeId);
  const approved = e?.approved;
  if (!live) return null;
  const items = p.items.filter((i) => i.month === month && i.employeeId === employeeId);
  const rule = p.rules.find((x) => x.employeeId === employeeId);
  const defPct = rule?.retentionPercent ?? office?.policy.retentionPercent ?? 15;
  const sig = (row: PayRow) => JSON.stringify({ e: row.earnings, d: row.deductions, g: row.gross, td: row.totalDeductions, n: row.net, rp: row.retentionPercent });
  const changed = !!approved && sig(approved.row) !== sig(live);
  const addOk = item.amount > 0 && item.label.trim();
  const isSA = r.role === "superadmin";

  return (
    <Modal wide title={`${live.name} – ${monthLabel(month)}`} onClose={onClose} footer={approved ? <>
      <Button variant="secondary" onClick={onClose}>Close</Button>
      <Button disabled={!changed || note.trim().length < 5} onClick={() => { p.correct(month, employeeId, me, note.trim()); onClose(); }}>Save correction</Button>
    </> : <Button onClick={onClose}>Done</Button>}>
      {approved && (
        <div className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900 ring-1 ring-amber-200">
          Approved by {nameOf(approved.by)} on {fmtDt(approved.at)} – net <b>{pkr(approved.row.net)}</b>. Changes below will <b>correct</b> the approved salary; the employee is notified.
          {e?.corrections.map((c, i) => <div key={i} className="text-xs">Corrected by {nameOf(c.by)} {fmtDt(c.at)}: {pkr(c.oldNet)} → {pkr(c.newNet)} – {c.note}</div>)}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-1 text-xs font-bold uppercase tracking-wider text-emerald-700">Earnings</div>
          <Lines lines={live.earnings} />
          <div className="mt-1 flex justify-between border-t border-navy-100 pt-1 text-[13px] font-bold"><span>Gross</span><span className="tabular">{pkr(live.gross)}</span></div>
        </div>
        <div>
          <div className="mb-1 text-xs font-bold uppercase tracking-wider text-rose-700">Deductions</div>
          <Lines lines={live.deductions} />
          <div className="mt-1 flex justify-between border-t border-navy-100 pt-1 text-[13px] font-bold"><span>Net salary</span><span className="tabular">{pkr(live.net)}</span></div>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-navy-50/50 p-3 ring-1 ring-navy-100">
        <div className="mb-2 text-[13px] font-semibold text-navy-900">One-time items this month</div>
        {items.length === 0 ? <p className="text-xs text-slate-500">None.</p> : (
          <ul className="mb-2 space-y-1">
            {items.map((i) => editItem?.id === i.id ? (
              <li key={i.id} className="grid gap-1.5 rounded-lg bg-white p-2 ring-1 ring-navy-100 sm:grid-cols-[140px_1fr_100px_auto_auto]">
                <Select value={editItem.code} onChange={(x) => setEditItem({ ...editItem, code: x.target.value as ItemCode })} options={ITEM_CODES.map((c) => ({ value: c, label: `${c} ${CODES[c].name}` }))} />
                <Input value={editItem.label} onChange={(x) => setEditItem({ ...editItem, label: x.target.value })} />
                <Input type="number" min={1} value={editItem.amount || ""} onChange={(x) => setEditItem({ ...editItem, amount: Number(x.target.value) })} />
                <Button size="sm" disabled={!editItem.label.trim() || !(editItem.amount > 0)} onClick={() => { p.updateItem(i.id, { code: editItem.code, label: editItem.label.trim(), amount: editItem.amount }); setEditItem(null); }}>Save</Button>
                <Button size="sm" variant="secondary" onClick={() => setEditItem(null)}>Cancel</Button>
              </li>
            ) : (
              <li key={i.id} className="flex items-center gap-2 text-[13px]">
                <Badge color={i.code === "F-051" ? "red" : "brand"}>{i.code}</Badge>
                <span className="min-w-0 flex-1 truncate">{i.label}</span>
                <span className="tabular font-semibold">{pkr(i.amount)}</span>
                <button className="text-slate-400 hover:text-brand-600" aria-label={`Edit ${i.label}`} onClick={() => setEditItem({ id: i.id, code: i.code, label: i.label, amount: i.amount })}><Pencil size={13} /></button>
                {isSA && <button className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${i.label}`} onClick={() => p.removeItem(i.id)}><Trash2 size={14} /></button>}
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-2 sm:grid-cols-[150px_1fr_120px_auto]">
          <Select value={item.code} onChange={(x) => setItem({ ...item, code: x.target.value as ItemCode })} options={ITEM_CODES.map((c) => ({ value: c, label: `${c} ${CODES[c].name}` }))} />
          <Input value={item.label} placeholder={item.code === "F-051" ? "Reason for the fine" : "e.g. Target achieved"} onChange={(x) => setItem({ ...item, label: x.target.value })} />
          <Input type="number" min={1} value={item.amount || ""} placeholder="Rs" onChange={(x) => setItem({ ...item, amount: Number(x.target.value) })} />
          <Button disabled={!addOk} onClick={() => { p.addItem(month, [employeeId], item.code, item.label.trim(), item.amount, me); setItem({ ...item, label: "", amount: 0 }); }}>Add</Button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Retention % this month" hint={`Default ${defPct}% of gross. Leave empty to use it.`}>
          <Input type="number" min={0} max={100} step={0.5} value={e?.retentionPercent ?? ""} placeholder={String(defPct)}
            onChange={(x) => p.setMonthRetention(month, employeeId, x.target.value === "" ? undefined : Math.min(100, Math.max(0, Number(x.target.value))))} />
        </Field>
        <Field label="Miscellaneous" hint={isSA ? "Fixed monthly rule (applies every month until changed)" : "Set by the Super Admin"}>
          {isSA ? (
            <div className="flex items-center gap-1.5">
              <Select className="!w-36" value={rule?.misc?.mode ?? ""}
                onChange={(x) => p.saveRule({ ...(rule ?? { employeeId }), misc: x.target.value ? { mode: x.target.value as "percent" | "fixed", value: rule?.misc?.value ?? 0, label: "Miscellaneous" } : undefined })}
                options={[{ value: "", label: "None / Policy" }, { value: "fixed", label: "Fixed Rs" }, { value: "percent", label: "% of gross" }]} />
              {rule?.misc && (
                <Input type="number" min={0} max={rule.misc.mode === "percent" ? 100 : undefined} className="!w-28" value={rule.misc.value || ""}
                  onChange={(x) => p.saveRule({ ...(rule ?? { employeeId }), misc: { ...rule.misc!, value: Math.max(0, Number(x.target.value)) } })} />
              )}
            </div>
          ) : (
            <div className="flex h-10 items-center text-[13px] text-navy-800">
              {rule?.misc ? (rule.misc.mode === "percent" ? `${rule.misc.value}% of gross` : `${pkr(rule.misc.value)} fixed`) : "From Office Policy"} every month
            </div>
          )}
        </Field>
      </div>
      {approved && (
        <Field label="Reason for the correction *" className="mt-3" hint={changed ? `Updated: Gross ${pkr(live.gross)} · Deductions ${pkr(live.totalDeductions)} · Net ${pkr(live.net)}` : "Make a change above first"}>
          <Textarea rows={2} value={note} onChange={(x) => setNote(x.target.value)} />
        </Field>
      )}
    </Modal>
  );
}

function Lines({ lines }: { lines: PayRow["earnings"] }) {
  return (
    <ul className="space-y-0.5 text-[13px]">
      {lines.map((l, i) => (
        <li key={i} className="flex items-baseline gap-2">
          <span className="w-14 shrink-0 text-[10px] font-semibold text-slate-400">{/\d/.test(l.code) ? l.code : ""}</span>
          <span className="min-w-0 flex-1 truncate">{l.label}{l.note && !/^DU/.test(l.note) ? <span className="text-[11px] text-slate-400"> · {l.note}</span> : null}</span>
          <span className="tabular">{pkr(l.amount)}</span>
        </li>
      ))}
    </ul>
  );
}
