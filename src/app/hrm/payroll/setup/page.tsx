"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Lock, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { usePayroll } from "@/components/payroll-store";
import { useOffice } from "@/components/office-store";
import { useRole } from "@/components/role-context";
import { useActor } from "@/components/crm/common";
import { Button, Field, Input, Loading, Select, Tabs } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import {
  BENEFIT_TYPES, CODES, ITEM_CODES, benefitApplies, monthLabel, prevMonth,
  type BenefitType, type EmpRule, type ItemCode,
} from "@/lib/payroll-types";
import { ymd } from "@/lib/dates";
import { pkr } from "@/lib/format";

type Tab = "rules" | "bulk" | "items";
type BulkCode = ItemCode | "BE-061";

export default function PayrollSetupPage() {
  const p = usePayroll();
  const office = useOffice();
  const r = useRole();
  const { me, can, employees, nameOf } = useActor();
  const [tab, setTab] = useState<Tab>("rules");
  const [draft, setDraft] = useState<Record<string, EmpRule>>({});
  const [saved, setSaved] = useState(false);
  const [month, setMonth] = useState("");
  const [bulk, setBulk] = useState<{ code: BulkCode; label: string; amount: number; btype: BenefitType; ids: string[]; dept: string; done?: string }>({ code: "B-021", label: "", amount: 0, btype: "Health Care", ids: [], dept: "" });
  const [batch, setBatch] = useState<{ code: BulkCode; label: string; amount: number; btype: BenefitType }[]>([]);
  const [editItem, setEditItem] = useState<{ id: string; code: ItemCode; label: string; amount: number } | null>(null);
  useEffect(() => { if (r.now && !month) setMonth(prevMonth(ymd(r.now).slice(0, 7))); }, [r.now, month]);

  if (!p || !office || !r.now || !month) return <Loading />;
  if (!(r.seesSalary && can("hrm/payroll", 2))) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />Only Super Admin, Admin and Accounts can open Payroll Setup.</div></Card>;
  const isSA = r.role === "superadmin";
  const defPct = office.policy.retentionPercent;
  const thisMonth = ymd(r.now).slice(0, 7);
  const ruleOf = (id: string): EmpRule => draft[id] ?? p.rules.find((x) => x.employeeId === id) ?? { employeeId: id };
  const setRule = (id: string, patch: Partial<EmpRule>) => { setSaved(false); setDraft({ ...draft, [id]: { ...ruleOf(id), ...patch } }); };
  const bad = Object.values(draft).some((x) => (x.retentionPercent !== undefined && (x.retentionPercent < 0 || x.retentionPercent > 100)) || (x.misc && (!(x.misc.value >= 0) || (x.misc.mode === "percent" && x.misc.value > 100))));
  const depts = Array.from(new Set(employees.map((e) => e.department))).sort();
  const shown = employees.filter((e) => !bulk.dept || e.department === bulk.dept);
  const draftOk = bulk.amount > 0 && (bulk.code === "BE-061" || bulk.label.trim().length > 0);
  const totalApply = batch.length + (draftOk ? 1 : 0);
  const bulkOk = bulk.ids.length > 0 && totalApply > 0;
  const items = p.items.filter((i) => i.month === month);

  return (
    <>
      <Link href="/hrm/payroll" className="mb-3 flex w-fit items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> Payroll</Link>
      <PageHeader title="Payroll Setup" subtitle="Fixed rules used every month, and one-time items for many employees at once" />

      <div className="mb-4 grid gap-2 text-[12px] sm:grid-cols-3 lg:grid-cols-5">
        {(["BA-01", "BE-061", "A-031", "B-021", "I-041", "F-051"] as const).map((c) => (
          <div key={c} className="rounded-xl bg-white px-3 py-2 ring-1 ring-navy-100">
            <div className="flex items-center gap-1.5"><Badge color={CODES[c].kind === "earning" ? "green" : "red"}>{c}</Badge><b className="text-navy-900">{CODES[c].name}</b></div>
            <div className="mt-0.5 text-slate-500">{CODES[c].hint}</div>
          </div>
        ))}
      </div>

      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { id: "rules", label: "Fixed rules per employee" },
        { id: "bulk", label: "Add to many employees" },
        { id: "items", label: "One-time items", count: items.length },
      ]} />

      {tab === "rules" && (
        <>
          {Object.keys(draft).length > 0 || saved ? (
            <div className={`sticky top-16 z-20 mb-3 flex items-center gap-3 rounded-2xl px-4 py-3 text-[13px] ring-1 ${saved ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-amber-50 text-amber-900 ring-amber-200"}`}>
              <span className="flex-1">{saved ? "Saved. Salaries not yet approved use the new rules." : bad ? <b>Check the highlighted values.</b> : <b>You have unsaved changes.</b>}</span>
              {!saved && <>
                <Button size="sm" variant="secondary" onClick={() => setDraft({})}>Undo</Button>
                <Button size="sm" disabled={bad} onClick={() => { Object.values(draft).forEach((x) => p.saveRule(x)); setDraft({}); setSaved(true); }}><Save size={14} /> Save</Button>
              </>}
            </div>
          ) : null}
          <Card bodyClass="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-[13px]">
                <thead>
                  <tr className="border-b border-navy-100 bg-navy-50/60 text-left text-[10.5px] uppercase tracking-wider text-navy-700/70">
                    <th className="px-4 py-2.5 font-semibold">Employee</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Basic · BA-01</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Benefits · BE-061</th>
                    <th className="px-2 py-2.5 font-semibold">Retention % of gross</th>
                    <th className="px-2 py-2.5 font-semibold">Miscellaneous {isSA ? "" : "(Super Admin only)"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-50">
                  {employees.map((e) => {
                    const rule = ruleOf(e.id);
                    const ben = p.benefits.filter((b) => b.employeeId === e.id && benefitApplies(b, thisMonth)).reduce((s, b) => s + b.monthly, 0);
                    const legacy = (office.policy.misc[e.id] ?? []).reduce((s, x) => s + x.amount, 0);
                    const pctBad = rule.retentionPercent !== undefined && (rule.retentionPercent < 0 || rule.retentionPercent > 100);
                    return (
                      <tr key={e.id} className={draft[e.id] ? "bg-amber-50/40" : ""}>
                        <td className="px-4 py-2"><div className="font-semibold text-navy-900">{e.name}</div><div className="text-[11px] text-slate-500">{e.designation} · {e.department}</div></td>
                        <td className="tabular px-2 py-2 text-right">{pkr(e.basicSalary)}</td>
                        <td className="tabular px-2 py-2 text-right">{ben ? pkr(ben) : "—"}</td>
                        <td className="px-2 py-2">
                          <Input type="number" min={0} max={100} step={0.5} className={`!w-24 ${pctBad ? "!ring-rose-400" : ""}`} value={rule.retentionPercent ?? ""} placeholder={`${defPct}`}
                            onChange={(x) => setRule(e.id, { retentionPercent: x.target.value === "" ? undefined : Number(x.target.value) })} aria-label={`Retention for ${e.name}`} />
                        </td>
                        <td className="px-2 py-2">
                          {isSA ? (
                            <div className="flex items-center gap-1.5">
                              <Select className="!w-32" value={rule.misc?.mode ?? ""} aria-label={`Miscellaneous type for ${e.name}`}
                                onChange={(x) => setRule(e.id, { misc: x.target.value ? { mode: x.target.value as "percent" | "fixed", value: rule.misc?.value ?? 0, label: "Miscellaneous" } : undefined })}
                                options={[{ value: "", label: legacy ? `Office Policy (${pkr(legacy)})` : "None" }, { value: "fixed", label: "Fixed Rs" }, { value: "percent", label: "% of gross" }]} />
                              {rule.misc && <Input type="number" min={0} className="!w-28" value={rule.misc.value || ""} aria-label={`Miscellaneous amount for ${e.name}`}
                                onChange={(x) => setRule(e.id, { misc: { ...rule.misc!, value: Number(x.target.value) } })} />}
                            </div>
                          ) : (
                            <span className="text-slate-600">{rule.misc ? (rule.misc.mode === "percent" ? `${rule.misc.value}% of gross` : pkr(rule.misc.value)) : legacy ? pkr(legacy) : "None"}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <p className="mt-2 text-xs text-slate-500">Empty retention = office default ({defPct}% of gross). Miscellaneous is deducted every month until changed. Benefits are managed in <Link href="/hrm/benefits" className="text-brand-600">Benefits</Link>; advances and loans in <Link href="/hrm/dues" className="text-brand-600">Recoverable Dues</Link>.</p>
        </>
      )}

      {tab === "bulk" && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card title="What to add">
            <div className="space-y-3">
              <Field label="Type">
                <Select value={bulk.code} onChange={(x) => setBulk({ ...bulk, code: x.target.value as BulkCode, done: undefined })}
                  options={[...ITEM_CODES.map((c) => ({ value: c, label: `${c} ${CODES[c].name} – one-time` })), { value: "BE-061", label: "BE-061 Benefit – every month" }]} />
              </Field>
              {bulk.code === "BE-061" ? (
                <Field label="Benefit"><Select value={bulk.btype} onChange={(x) => setBulk({ ...bulk, btype: x.target.value as BenefitType })} options={BENEFIT_TYPES} /></Field>
              ) : (
                <Field label={bulk.code === "F-051" ? "Reason *" : "Name on slip *"}><Input value={bulk.label} placeholder={bulk.code === "I-041" ? "e.g. December target" : bulk.code === "F-051" ? "e.g. Late for meeting" : "e.g. Eid bonus"} onChange={(x) => setBulk({ ...bulk, label: x.target.value, done: undefined })} /></Field>
              )}
              <Field label={bulk.code === "BE-061" ? "Amount per month (Rs) *" : "Amount each (Rs) *"}><Input type="number" min={1} value={bulk.amount || ""} onChange={(x) => setBulk({ ...bulk, amount: Number(x.target.value), done: undefined })} /></Field>
              <Field label={bulk.code === "BE-061" ? "Starting from" : "Salary month"}>
                <Select value={month} onChange={(x) => setMonth(x.target.value)} options={[thisMonth, prevMonth(thisMonth)].map((m) => ({ value: m, label: monthLabel(m) }))} />
              </Field>
              {batch.length > 0 && (
                <div className="rounded-xl bg-navy-50/70 p-2.5 ring-1 ring-navy-100">
                  <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-navy-700/70">Queued items ({batch.length})</div>
                  <ul className="space-y-1">
                    {batch.map((it, idx) => (
                      <li key={idx} className="flex items-center gap-2 text-xs">
                        <Badge color={it.code === "F-051" ? "red" : "brand"}>{it.code}</Badge>
                        <span className="min-w-0 flex-1 truncate text-navy-900">{it.code === "BE-061" ? (it.label || it.btype) : it.label}</span>
                        <span className="tabular font-semibold">{pkr(it.amount)}</span>
                        <button type="button" className="text-slate-400 hover:text-rose-600" aria-label="Remove queued item" onClick={() => setBatch(batch.filter((_, j) => j !== idx))}><Trash2 size={13} /></button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex gap-2">
                <Button variant="secondary" className="shrink-0" disabled={!draftOk} onClick={() => {
                  setBatch([...batch, { code: bulk.code, label: bulk.label.trim(), amount: bulk.amount, btype: bulk.btype }]);
                  setBulk({ ...bulk, label: "", amount: 0, done: undefined });
                }}><Plus size={14} /> Add to list</Button>
                <Button className="flex-1" disabled={!bulkOk} onClick={() => {
                  const list = [...batch, ...(draftOk ? [{ code: bulk.code, label: bulk.label.trim(), amount: bulk.amount, btype: bulk.btype }] : [])];
                  list.forEach((it, bIdx) => {
                    if (it.code === "BE-061") {
                      bulk.ids.forEach((id, i) => p.saveBenefit({ id: `BN${Date.now().toString(36)}${bIdx}${i}`, employeeId: id, type: it.btype, label: it.label || it.btype, monthly: it.amount, fromMonth: month, active: true, createdById: me }));
                    } else {
                      p.addItem(month, bulk.ids, it.code, it.label, it.amount, me);
                    }
                  });
                  setBatch([]);
                  setBulk({ ...bulk, ids: [], label: "", amount: 0, done: `Added ${list.length} item${list.length > 1 ? "s" : ""} to ${bulk.ids.length} employee${bulk.ids.length > 1 ? "s" : ""}.` });
                }}>Apply {totalApply > 1 ? `${totalApply} items ` : ""}to {bulk.ids.length || "…"} employee{bulk.ids.length === 1 ? "" : "s"}</Button>
              </div>
              {bulk.done && <div className="flex items-center gap-1.5 text-[13px] text-emerald-700"><CheckCircle2 size={15} /> {bulk.done}</div>}
            </div>
          </Card>
          <Card title={`Employees (${bulk.ids.length} selected)`} className="xl:col-span-2">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {["", ...depts].map((d) => (
                <button key={d || "all"} onClick={() => setBulk({ ...bulk, dept: d })} className={`rounded-full px-3 py-1 text-xs font-semibold ${bulk.dept === d ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-700"}`}>{d || "All departments"}</button>
              ))}
              <button className="ml-auto text-xs font-semibold text-brand-600" onClick={() => setBulk({ ...bulk, ids: Array.from(new Set([...bulk.ids, ...shown.map((e) => e.id)])) })}>Select all shown</button>
              <button className="text-xs font-semibold text-slate-500" onClick={() => setBulk({ ...bulk, ids: [] })}>Clear</button>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((e) => (
                <label key={e.id} className={`flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-[13px] ring-1 ${bulk.ids.includes(e.id) ? "bg-brand-50 ring-brand-200" : "ring-navy-100"}`}>
                  <input type="checkbox" checked={bulk.ids.includes(e.id)} onChange={() => setBulk({ ...bulk, done: undefined, ids: bulk.ids.includes(e.id) ? bulk.ids.filter((x) => x !== e.id) : [...bulk.ids, e.id] })} />
                  <span className="min-w-0"><span className="block truncate font-semibold text-navy-900">{e.name}</span><span className="text-[11px] text-slate-500">{e.department}</span></span>
                </label>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "items" && (
        <Card title={`One-time items – ${monthLabel(month)}`} action={{ label: month === thisMonth ? "Show last month" : "Show this month", onClick: () => setMonth(month === thisMonth ? prevMonth(thisMonth) : thisMonth) }} bodyClass="p-0">
          {items.length === 0 ? <Empty>No one-time items for this month</Empty> : (
            <ul className="divide-y divide-navy-50">
              {items.map((i) => editItem?.id === i.id ? (
                <li key={i.id} className="grid items-center gap-2 bg-amber-50/40 px-4 py-2.5 text-[13px] sm:grid-cols-[180px_145px_1fr_110px_auto_auto] sm:px-5">
                  <span className="truncate font-semibold text-navy-900">{nameOf(i.employeeId)}</span>
                  <Select value={editItem.code} onChange={(x) => setEditItem({ ...editItem, code: x.target.value as ItemCode })} options={ITEM_CODES.map((c) => ({ value: c, label: `${c} ${CODES[c].name}` }))} />
                  <Input value={editItem.label} onChange={(x) => setEditItem({ ...editItem, label: x.target.value })} />
                  <Input type="number" min={1} value={editItem.amount || ""} onChange={(x) => setEditItem({ ...editItem, amount: Number(x.target.value) })} />
                  <Button size="sm" disabled={!editItem.label.trim() || !(editItem.amount > 0)} onClick={() => { p.updateItem(i.id, { code: editItem.code, label: editItem.label.trim(), amount: editItem.amount }); setEditItem(null); }}>Save</Button>
                  <Button size="sm" variant="secondary" onClick={() => setEditItem(null)}>Cancel</Button>
                </li>
              ) : (
                <li key={i.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px] sm:px-5">
                  <Badge color={i.code === "F-051" ? "red" : "brand"}>{i.code}</Badge>
                  <span className="min-w-0 flex-1"><b className="text-navy-900">{nameOf(i.employeeId)}</b> · {i.label} <span className="text-xs text-slate-400">by {nameOf(i.byId)}</span></span>
                  <span className="tabular font-semibold">{pkr(i.amount)}</span>
                  <button className="text-slate-400 hover:text-brand-600" aria-label={`Edit ${i.label}`} onClick={() => setEditItem({ id: i.id, code: i.code, label: i.label, amount: i.amount })}><Pencil size={14} /></button>
                  {isSA && <button className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${i.label}`} onClick={() => p.removeItem(i.id)}><Trash2 size={14} /></button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}
