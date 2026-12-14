"use client";

import Link from "next/link";
import { useState } from "react";
import { HandCoins, Plus, Wallet, CheckCircle2 } from "lucide-react";
import { usePayroll } from "@/components/payroll-store";
import { useRole } from "@/components/role-context";
import { useActor, PersonSelect, Pills } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat, Progress } from "@/components/ui";
import { dueLeft, monthLabel, type DueKind, type EmployeeDue } from "@/lib/payroll-types";
import { fmtDate, ymd } from "@/lib/dates";
import { pkr, pkrShort } from "@/lib/format";

type View = "open" | "done" | "all";

export default function DuesPage() {
  const p = usePayroll();
  const r = useRole();
  const { me, can, inScope, nameOf, employees } = useActor();
  const [view, setView] = useState<View>("open");
  const [add, setAdd] = useState<{ employeeId: string; kind: DueKind; amount: number; monthly: number; startMonth: string; note: string; tried: boolean } | null>(null);
  const [cash, setCash] = useState<{ d: EmployeeDue; amount: number } | null>(null);
  const [off, setOff] = useState<{ d: EmployeeDue; reason: string } | null>(null);
  if (!p || !r.now) return <Loading />;
  const today = ymd(r.now);
  const canAdd = can("hrm/dues", 2);
  const isSA = r.role === "superadmin";
  const mineOnly = r.perm("hrm/dues").scope === "own";
  const list = p.dues.filter((d) => inScope("hrm/dues", [d.employeeId]));
  const open = list.filter((d) => dueLeft(d) > 0);
  const done = list.filter((d) => dueLeft(d) === 0);
  const rows = (view === "open" ? open : view === "done" ? done : list);
  const nextMonth = today.slice(0, 7);
  const errs = add ? {
    employeeId: !add.employeeId ? "Choose the employee" : "",
    amount: !(add.amount > 0) ? "Enter the amount" : "",
    monthly: !(add.monthly > 0) ? "Enter the monthly instalment" : add.monthly > add.amount ? "Can't be more than the amount" : "",
    startMonth: !/^\d{4}-\d{2}$/.test(add.startMonth) ? "Choose the month" : "",
  } : {};

  return (
    <>
      <PageHeader title={mineOnly ? "My Dues" : "Recoverable Dues"} subtitle="Advances and loans to staff, recovered from salary every month"
        right={canAdd && <Button onClick={() => setAdd({ employeeId: "", kind: "Advance salary", amount: 0, monthly: 0, startMonth: nextMonth, note: "", tried: false })}><Plus size={15} /> Add advance / loan</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Still to recover" color="amber" value={pkrShort(open.reduce((s, d) => s + dueLeft(d), 0))} icon={HandCoins} hint={`${open.length} open`} />
        <Stat label="Monthly deduction" color="indigo" value={pkrShort(open.reduce((s, d) => s + Math.min(d.monthly, dueLeft(d)), 0))} icon={Wallet} hint="From next payroll" />
        <Stat label="Cleared" value={String(done.length)} icon={CheckCircle2} tone="good" />
      </div>
      <div className="mb-3"><Pills<View> value={view} onChange={setView} items={[{ id: "open", label: "Open", count: open.length }, { id: "done", label: "Cleared", count: done.length }, { id: "all", label: "All", count: list.length }]} /></div>
      <Card bodyClass="p-0">
        {rows.length === 0 ? <Empty>Nothing here</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((d) => {
              const left = dueLeft(d);
              const paid = d.amount - left;
              return (
                <li key={d.id} className="px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/hrm/employees/${d.employeeId}`} className="text-[13px] font-semibold text-navy-900 hover:text-brand-700">{nameOf(d.employeeId)}</Link>
                    <Badge color="navy">{d.kind}</Badge>
                    {d.writtenOff ? <Badge color="gray">Written off</Badge> : left === 0 ? <Badge color="green">Cleared</Badge> : <Badge color="amber">{pkr(d.monthly)}/month</Badge>}
                    <span className="tabular ml-auto text-sm font-bold">{pkr(left)} <span className="text-xs font-normal text-slate-400">of {pkr(d.amount)}</span></span>
                  </div>
                  <div className="mt-1.5"><Progress value={Math.round((paid / d.amount) * 100)} /></div>
                  <div className="mt-1 text-xs text-slate-500">From {monthLabel(d.startMonth)}{d.note ? ` · ${d.note}` : ""} · added by {nameOf(d.createdById)}</div>
                  {d.recovered.length > 0 && <div className="text-xs text-slate-500">Recovered: {d.recovered.map((x) => `${pkr(x.amount)} ${x.how === "payroll" ? `(${monthLabel(x.month!)} salary)` : `(cash ${fmtDate(x.date)})`}`).join(" · ")}</div>}
                  {d.writtenOff && <div className="text-xs text-slate-500">Written off by {nameOf(d.writtenOff.byId)}: {d.writtenOff.reason}</div>}
                  {left > 0 && (canAdd || isSA) && (
                    <div className="mt-2 flex gap-2 print:hidden">
                      {canAdd && <Button size="sm" variant="secondary" onClick={() => setCash({ d, amount: left })}>Paid back in cash</Button>}
                      {isSA && <Button size="sm" variant="secondary" onClick={() => setOff({ d, reason: "" })}>Write off</Button>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {add && (
        <Modal title="Add advance / loan" onClose={() => setAdd(null)} footer={<>
          <Button variant="secondary" onClick={() => setAdd(null)}>Cancel</Button>
          <Button onClick={() => {
            if (Object.values(errs).some(Boolean)) { setAdd({ ...add, tried: true }); return; }
            p.addDue({ employeeId: add.employeeId, kind: add.kind, amount: add.amount, monthly: add.monthly, startMonth: add.startMonth, note: add.note.trim(), createdById: me }); setAdd(null);
          }}>Save</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Employee *" className="sm:col-span-2" error={add.tried ? errs.employeeId : ""}>
              <PersonSelect value={add.employeeId} onChange={(v) => setAdd({ ...add, employeeId: v })} people={employees.map((e) => ({ id: e.id, name: `${e.name} – ${e.department}` }))} allLabel="Choose…" />
            </Field>
            <Field label="Type"><Select value={add.kind} onChange={(e) => setAdd({ ...add, kind: e.target.value as DueKind })} options={["Advance salary", "Loan", "Other"]} /></Field>
            <Field label="Amount (Rs) *" error={add.tried ? errs.amount : ""}><Input type="number" min={1} value={add.amount || ""} onChange={(e) => setAdd({ ...add, amount: Number(e.target.value) })} /></Field>
            <Field label="Deduct each month (Rs) *" error={add.tried ? errs.monthly : ""} hint={add.amount > 0 && add.monthly > 0 ? `${Math.ceil(add.amount / add.monthly)} months` : undefined}><Input type="number" min={1} value={add.monthly || ""} onChange={(e) => setAdd({ ...add, monthly: Number(e.target.value) })} /></Field>
            <Field label="Start from salary of *" error={add.tried ? errs.startMonth : ""}><Input type="month" value={add.startMonth} onChange={(e) => setAdd({ ...add, startMonth: e.target.value })} /></Field>
            <Field label="Note" className="sm:col-span-2"><Textarea rows={2} value={add.note} placeholder="e.g. Approved in request RQ-104" onChange={(e) => setAdd({ ...add, note: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
      {cash && (
        <Modal title={`Cash received – ${nameOf(cash.d.employeeId)}`} onClose={() => setCash(null)} footer={<>
          <Button variant="secondary" onClick={() => setCash(null)}>Cancel</Button>
          <Button disabled={!(cash.amount > 0) || cash.amount > dueLeft(cash.d)} onClick={() => { p.recordCash(cash.d.id, cash.amount, me); setCash(null); }}>Save</Button>
        </>}>
          <Field label="Amount (Rs)" hint={`Left: ${pkr(dueLeft(cash.d))}`}><Input type="number" min={1} value={cash.amount || ""} onChange={(e) => setCash({ ...cash, amount: Number(e.target.value) })} /></Field>
        </Modal>
      )}
      {off && (
        <Modal title="Write off this due?" onClose={() => setOff(null)} footer={<>
          <Button variant="secondary" onClick={() => setOff(null)}>Cancel</Button>
          <Button variant="danger" disabled={!off.reason.trim()} onClick={() => { p.writeOff(off.d.id, off.reason.trim(), me); setOff(null); }}>Write off {pkr(dueLeft(off.d))}</Button>
        </>}>
          <p className="mb-3 text-[13px] text-slate-600">Nothing more will be deducted from {nameOf(off.d.employeeId)}&apos;s salary for this.</p>
          <Field label="Reason *"><Textarea rows={2} value={off.reason} onChange={(e) => setOff({ ...off, reason: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  );
}
