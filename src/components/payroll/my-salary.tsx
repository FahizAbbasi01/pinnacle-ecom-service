"use client";

import Link from "next/link";
import { useState } from "react";
import { FileText, MessageSquareWarning, Wallet } from "lucide-react";
import { usePayroll } from "../payroll-store";
import { useActor } from "../crm/common";
import { Button, Field, Modal, Textarea } from "../forms";
import { Badge, Card } from "../ui";
import { APPEALABLE, SALARY_STATUS, monthLabel } from "@/lib/payroll-types";
import { fmtDt } from "@/lib/dates";
import { pkr } from "@/lib/format";

/**
 * The employee's own salary: status for each month (always visible), the slip once
 * the Super Admin approves it, and an Appeal button when the salary is on hold or frozen.
 */
export function MySalaryCard({ limit = 3, className = "" }: { limit?: number; className?: string }) {
  const p = usePayroll();
  const { me } = useActor();
  const [appeal, setAppeal] = useState<{ month: string; text: string; sent?: boolean } | null>(null);
  if (!p) return null;
  const months = p.runs.filter((r) => r.emp[me] || r.month).sort((a, b) => b.month.localeCompare(a.month)).slice(0, limit);
  if (!months.length) return null;
  return (
    <Card title="My salary" action={{ label: "All slips", href: "/hrm/payroll" }} className={className} bodyClass="p-0">
      <ul className="divide-y divide-navy-50">
        {months.map((r) => {
          const e = r.emp[me];
          const status = e?.status ?? "creation";
          const s = SALARY_STATUS[status];
          const row = e?.approved?.row;
          const lastAppeal = e?.appeals[e.appeals.length - 1];
          return (
            <li key={r.month} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-lime-100 text-lime-700"><Wallet size={16} /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-semibold text-navy-900">{monthLabel(r.month)}</span>
                  <Badge color={s.color}>{s.label}</Badge>
                  {!row && <Badge color="gray">Approval pending</Badge>}
                </div>
                <div className="text-xs text-slate-500">
                  {row ? <>Net {pkr(row.net)}{e?.disbursed ? ` · paid ${fmtDt(e.disbursed.at)}` : ""}</> : "Your slip appears after the Super Admin approves it."}
                  {lastAppeal && <> · Appeal sent {fmtDt(lastAppeal.at)} – <Link href={`/requests/${lastAppeal.requestId}`} className="text-brand-600">view</Link></>}
                </div>
              </div>
              {row && <Link href={`/hrm/payroll/slip/${me}?m=${r.month}`}><Button size="sm" variant="secondary"><FileText size={13} /> Slip</Button></Link>}
              {APPEALABLE.includes(status) && <Button size="sm" variant="danger" onClick={() => setAppeal({ month: r.month, text: "" })}><MessageSquareWarning size={13} /> Appeal</Button>}
            </li>
          );
        })}
      </ul>
      {appeal && (
        <Modal title={`Appeal – ${monthLabel(appeal.month)} salary`} onClose={() => setAppeal(null)} footer={appeal.sent ? <Button onClick={() => setAppeal(null)}>Close</Button> : <>
          <Button variant="secondary" onClick={() => setAppeal(null)}>Cancel</Button>
          <Button disabled={appeal.text.trim().length < 10} onClick={() => { p.appeal(appeal.month, me, appeal.text.trim()); setAppeal({ ...appeal, sent: true }); }}>Send appeal</Button>
        </>}>
          {appeal.sent ? <p className="text-[13px] text-emerald-700">Your appeal was sent to Admin. You can follow it in Requests & Approvals.</p> : <>
            <p className="mb-3 text-[13px] text-slate-600">Explain why your salary should be released. Admin and the Super Admin will see it and reply in Requests & Approvals.</p>
            <Field label="Your explanation *" hint="At least 10 characters"><Textarea rows={4} value={appeal.text} onChange={(x) => setAppeal({ ...appeal, text: x.target.value })} /></Field>
          </>}
        </Modal>
      )}
    </Card>
  );
}
