"use client";

import Link from "next/link";
import { useState } from "react";
import { HeartHandshake, Plus, Pencil, Car, Home, HeartPulse, Gift } from "lucide-react";
import { usePayroll } from "@/components/payroll-store";
import { useRole } from "@/components/role-context";
import { useActor, PersonSelect } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { BENEFIT_TYPES, benefitApplies, monthLabel, type Benefit, type BenefitType } from "@/lib/payroll-types";
import { ymd } from "@/lib/dates";
import { pkr, pkrShort } from "@/lib/format";

const ICON: Record<BenefitType, typeof Car> = { "Health Care": HeartPulse, Traveling: Car, Residence: Home, Other: Gift };

export default function BenefitsPage() {
  const p = usePayroll();
  const r = useRole();
  const { me, can, inScope, nameOf, employees } = useActor();
  const [edit, setEdit] = useState<(Omit<Benefit, "createdAt"> & { createdAt?: string; tried?: boolean }) | null>(null);
  if (!p || !r.now) return <Loading />;
  const month = ymd(r.now).slice(0, 7);
  const canEdit = can("hrm/benefits", 2);
  const own = r.perm("hrm/benefits").scope === "own";
  const list = p.benefits.filter((b) => inScope("hrm/benefits", [b.employeeId]));
  const live = list.filter((b) => benefitApplies(b, month));
  const errs = edit ? {
    employeeId: !edit.employeeId ? "Choose the employee" : "",
    monthly: !(edit.monthly > 0) ? "Enter the monthly amount" : "",
    toMonth: edit.toMonth && edit.toMonth < edit.fromMonth ? "Must be after the start month" : "",
  } : {};

  return (
    <>
      <PageHeader title={own ? "My Benefits" : "Employee Benefits"} subtitle="Monthly allowances (health care, travel, residence…) added to the salary slip"
        right={canEdit && <Button onClick={() => setEdit({ id: `BN${Date.now().toString(36)}`, employeeId: "", type: "Health Care", label: "", monthly: 0, fromMonth: month, active: true, createdById: me })}><Plus size={15} /> Add benefit</Button>} />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {BENEFIT_TYPES.map((t) => {
          const I = ICON[t];
          const x = live.filter((b) => b.type === t);
          return <Stat key={t} label={t} value={pkrShort(x.reduce((s, b) => s + b.monthly, 0))} icon={I} color={t === "Health Care" ? "rose" : t === "Traveling" ? "sky" : t === "Residence" ? "amber" : "violet"} hint={`${x.length} employee${x.length === 1 ? "" : "s"} · per month`} />;
        })}
      </div>
      <Card bodyClass="p-0">
        {list.length === 0 ? <Empty><HeartHandshake className="mx-auto mb-1 text-slate-300" size={18} />No benefits yet</Empty> : (
          <ul className="divide-y divide-navy-50">
            {list.map((b) => {
              const I = ICON[b.type];
              const on = benefitApplies(b, month);
              return (
                <li key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-pink-100 text-pink-700"><I size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link href={`/hrm/employees/${b.employeeId}`} className="text-[13px] font-semibold text-navy-900 hover:text-brand-700">{nameOf(b.employeeId)}</Link>
                      <Badge color="navy">{b.type}</Badge>
                      {!on && <Badge color="gray">{b.active ? "Not in this month" : "Stopped"}</Badge>}
                    </div>
                    <div className="text-xs text-slate-500">{b.label || b.type} · from {monthLabel(b.fromMonth)}{b.toMonth ? ` to ${monthLabel(b.toMonth)}` : ""}</div>
                  </div>
                  <span className="tabular text-sm font-bold">{pkr(b.monthly)}<span className="text-xs font-normal text-slate-400">/month</span></span>
                  {canEdit && <button className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-navy-50 hover:text-brand-600 print:hidden" aria-label={`Edit ${b.label}`} onClick={() => setEdit({ ...b })}><Pencil size={15} /></button>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {edit && (
        <Modal title={p.benefits.some((x) => x.id === edit.id) ? "Edit benefit" : "Add benefit"} onClose={() => setEdit(null)} footer={<>
          <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
          <Button onClick={() => {
            if (Object.values(errs).some(Boolean)) { setEdit({ ...edit, tried: true }); return; }
            const { tried, ...b } = edit; void tried;
            p.saveBenefit({ ...b, label: b.label.trim() || b.type, toMonth: b.toMonth || undefined }); setEdit(null);
          }}>Save</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Employee *" className="sm:col-span-2" error={edit.tried ? errs.employeeId : ""}>
              <PersonSelect value={edit.employeeId} onChange={(v) => setEdit({ ...edit, employeeId: v })} people={employees.map((e) => ({ id: e.id, name: `${e.name} – ${e.department}` }))} allLabel="Choose…" />
            </Field>
            <Field label="Type"><Select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as BenefitType })} options={BENEFIT_TYPES} /></Field>
            <Field label="Name on slip"><Input value={edit.label} placeholder="e.g. Fuel allowance" onChange={(e) => setEdit({ ...edit, label: e.target.value })} /></Field>
            <Field label="Monthly amount (Rs) *" error={edit.tried ? errs.monthly : ""}><Input type="number" min={1} value={edit.monthly || ""} onChange={(e) => setEdit({ ...edit, monthly: Number(e.target.value) })} /></Field>
            <Field label="Status"><Select value={edit.active ? "1" : "0"} onChange={(e) => setEdit({ ...edit, active: e.target.value === "1" })} options={[{ value: "1", label: "Active" }, { value: "0", label: "Stopped" }]} /></Field>
            <Field label="From month"><Input type="month" value={edit.fromMonth} onChange={(e) => setEdit({ ...edit, fromMonth: e.target.value })} /></Field>
            <Field label="Until month (optional)" error={errs.toMonth}><Input type="month" value={edit.toMonth ?? ""} onChange={(e) => setEdit({ ...edit, toMonth: e.target.value || undefined })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
