"use client";

import Link from "next/link";
import { use, useState } from "react";
import { ArrowLeft, Check, Lock, Printer, X } from "lucide-react";
import { usePayroll } from "@/components/payroll-store";
import { useBilling } from "@/components/billing-store";
import { useHR } from "@/components/hr-store";
import { useRole } from "@/components/role-context";
import { useActor } from "@/components/crm/common";
import { Letterhead, Paper } from "@/components/billing/common";
import { Button, Field, Input, Loading, Modal, Textarea } from "@/components/forms";
import { Badge, Card, Empty } from "@/components/ui";
import { LetterStatus, LETTER_COLOR } from "@/components/hr/letters";
import { monthLabel } from "@/lib/payroll-types";
import { fmtDate, fmtDt } from "@/lib/dates";
import { pkr } from "@/lib/format";

export default function LetterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const p = usePayroll();
  const b = useBilling();
  const hr = useHR();
  const r = useRole();
  const { me, can, inScope, nameOf } = useActor();
  const [approve, setApprove] = useState<{ salary: number } | null>(null);
  const [reject, setReject] = useState<string | null>(null);
  if (!p || !b || !hr) return <Loading />;
  const l = p.letters.find((x) => x.id === id);
  if (!l) return <Card><Empty>Letter not found. <Link href="/hrm/letters" className="text-brand-600">Back</Link></Empty></Card>;
  const own = l.employeeId === me;
  const allowed = (inScope("hrm/letters", [l.employeeId]) && (l.status === "issued" || can("hrm/letters", 2))) || l.createdById === me;
  if (!allowed || (own && l.status !== "issued" && l.createdById !== me)) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You can&apos;t see this letter.</div></Card>;
  const e = hr.employee(l.employeeId);
  const isSA = r.role === "superadmin";

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
        <Link href="/hrm/letters" className="flex items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> HR Documents</Link>
        <Badge color={LETTER_COLOR[l.type]}>{l.type}</Badge>
        <LetterStatus l={l} />
        <span className="text-xs text-slate-500">by {nameOf(l.createdById)} · {fmtDt(l.createdAt)}{l.issuedBy ? ` · issued by ${nameOf(l.issuedBy)}` : ""}</span>
        <div className="ml-auto flex gap-2">
          {l.status === "pending_sa" && isSA && <>
            <Button size="sm" onClick={() => setApprove({ salary: l.newSalary ?? e?.basicSalary ?? 0 })}><Check size={14} /> Approve & issue</Button>
            <Button size="sm" variant="secondary" onClick={() => setReject("")}><X size={14} /> Reject</Button>
          </>}
          <Button size="sm" variant="secondary" onClick={() => window.print()} data-keep><Printer size={14} /> Print / PDF</Button>
        </div>
      </div>
      {l.status === "rejected" && <div className="mx-auto mb-3 max-w-[820px] rounded-xl bg-rose-50 px-4 py-2 text-[13px] text-rose-800 ring-1 ring-rose-200 print:hidden">Not approved{l.rejectNote ? `: ${l.rejectNote}` : "."}</div>}
      {l.status === "pending_sa" && (
        <div className="mx-auto mb-3 max-w-[820px] rounded-xl bg-amber-50 px-4 py-2 text-[13px] text-amber-900 ring-1 ring-amber-200 print:hidden">
          Waiting for the Super Admin. {l.type === "Promotion" ? `On approval ${e?.name}'s designation${r.seesSalary ? " and salary" : ""} will be updated.` : l.suspendLogin ? `On approval ${e?.name} will be marked In-Active and their login suspended.` : ""}
        </div>
      )}
      <Paper>
        <Letterhead s={b.settings} title={`${l.type.toUpperCase()} LETTER`} number={l.number} />
        <div className="mt-6 text-[13px]">
          <div className="text-right">{fmtDate(l.date, { day: "numeric", month: "long", year: "numeric" })}</div>
          <div className="mt-4">
            <div className="font-bold">{e?.name}</div>
            <div>{e?.designation} – {e?.department}</div>
            <div>Employee ID: {l.employeeId}{e?.cnic ? ` · CNIC ${e.cnic}` : ""}</div>
          </div>
          <div className="mt-5 font-bold underline decoration-brand-500 underline-offset-4">Subject: {l.subject}</div>
          <div className="mt-4">Dear {e?.name?.split(" ")[0]},</div>
          <div className="mt-3 whitespace-pre-line leading-relaxed">{l.body}</div>
          {l.type === "Fine" && l.amount && <div className="mt-4 inline-block rounded-lg bg-rose-50 px-3 py-2 font-semibold text-rose-800 ring-1 ring-rose-200">Fine: {pkr(l.amount)} – deducted from {l.month ? monthLabel(l.month) : ""} salary</div>}
          <div className="mt-10 grid grid-cols-2 gap-10 text-[12px]">
            <div><div className="h-10" /><div className="border-t border-navy-300 pt-1">For {b.settings.company.name}</div><div className="text-slate-500">{l.issuedBy ? nameOf(l.issuedBy) : ""}</div></div>
            <div className="text-right"><div className="h-10" /><div className="border-t border-navy-300 pt-1">Received by (employee signature)</div></div>
          </div>
        </div>
        <div className="mt-8 text-center text-[11px] italic text-brand-700">{b.settings.company.name} — {b.settings.company.tagline}</div>
      </Paper>

      {approve && (
        <Modal title={`Approve ${l.type.toLowerCase()} letter`} onClose={() => setApprove(null)} footer={<>
          <Button variant="secondary" onClick={() => setApprove(null)}>Back</Button>
          <Button onClick={() => { p.decideLetter(l.id, true, me, l.type === "Promotion" ? { newSalary: approve.salary || undefined } : undefined); setApprove(null); }}>Approve & issue</Button>
        </>}>
          {l.type === "Promotion" && (
            <div className="space-y-3 text-[13px]">
              <p>{e?.name}: {e?.designation} → <b>{l.newDesignation}</b></p>
              <Field label="New basic salary (Rs)" hint={`Current: ${pkr(e?.basicSalary ?? 0)}`}><Input type="number" min={0} value={approve.salary || ""} onChange={(x) => setApprove({ salary: Number(x.target.value) })} /></Field>
            </div>
          )}
          {l.type === "Termination" && <p className="text-[13px] text-slate-700">{e?.name} will be marked <b>In-Active</b>{l.suspendLogin ? <> and their <b>login suspended</b></> : ""}. This can be undone from Employee Profiles and Roles & Permissions.</p>}
          <p className="mt-3 text-xs text-slate-500">The employee is notified and can see and print the letter.</p>
        </Modal>
      )}
      {reject !== null && (
        <Modal title="Reject letter" onClose={() => setReject(null)} footer={<>
          <Button variant="secondary" onClick={() => setReject(null)}>Back</Button>
          <Button variant="danger" disabled={!reject.trim()} onClick={() => { p.decideLetter(l.id, false, me, undefined, reject.trim()); setReject(null); }}>Reject</Button>
        </>}>
          <Field label="Reason *"><Textarea rows={3} value={reject} onChange={(x) => setReject(x.target.value)} /></Field>
        </Modal>
      )}
    </>
  );
}
