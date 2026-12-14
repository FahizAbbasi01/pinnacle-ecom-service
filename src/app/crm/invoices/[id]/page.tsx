"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { ArrowLeft, Ban, CalendarClock, Check, FileCheck2, Lock, Pencil, Printer, Receipt, Send, Wallet, X, MessageCircle } from "lucide-react";
import { useBilling } from "@/components/billing-store";
import { useBillingActor, DocSheet, DocStatus } from "@/components/billing/common";
import { AttachPicker, AttachmentList } from "@/components/requests/common";
import { ApprovalTrail } from "@/components/hr/common";
import { waLink } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty } from "@/components/ui";
import { useRole } from "@/components/role-context";
import { instalmentState, totalsOf, type ApprovalReq, type Payment } from "@/lib/billing-types";
import type { Attachment } from "@/lib/request-types";
import { addDays, fmtDate, fmtDt, ymd } from "@/lib/dates";
import { pkr } from "@/lib/format";

const METHODS: Payment["method"][] = ["Bank transfer", "Cash", "Cheque", "Online wallet"];

export default function DocPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const b = useBilling();
  const { now } = useRole();
  const a = useBillingActor();
  const router = useRouter();
  const [pay, setPay] = useState<{ amount: number; date: string; method: Payment["method"]; reference: string; bankId: string; proof: Attachment[]; tried: boolean } | null>(null);
  const [cancel, setCancel] = useState<{ reason: string; proof: Attachment[]; tried: boolean } | null>(null);
  const [inst, setInst] = useState<{ reason: string; dates: string[]; tried: boolean } | null>(null);
  const [reject, setReject] = useState<{ which: "cancel" | "instalment"; note: string } | null>(null);

  if (!b || !now) return <Loading />;
  const d = b.get(id);
  if (!d) return <Card><Empty>Not found. <Link href="/crm/invoices" className="text-brand-600">Back</Link></Empty></Card>;
  const approver = (d.cancelReq && a.canDecide(d.cancelReq)) || (d.instalmentReq && a.canDecide(d.instalmentReq));
  if (!a.seesDoc(d) && !approver) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />This document belongs to someone else.</div></Card>;

  const today = ymd(now);
  const t = totalsOf(d);
  const quote = d.kind === "quotation";
  const mine = d.ownerId === a.me || d.createdById === a.me;
  const open = (r?: ApprovalReq) => !!r && r.stage !== "approved" && r.stage !== "rejected";
  const live = !quote && d.status !== "cancelled";
  const plan = instalmentState(d, today);
  const nextDue = plan.find((p) => p.status !== "paid");
  const canEditQuote = quote && (d.status === "draft" || d.status === "sent") && (mine || a.canPrice);
  const shareText = `Assalam o Alaikum ${d.customer.name}, ${quote ? "here is your quotation" : "here is your invoice"} ${d.number} from ${b.settings.company.name} for ${pkr(t.total)}.${!quote && nextDue ? ` Amount due now: ${pkr(nextDue.left)} by ${fmtDate(nextDue.dueDate)}.` : ""} Please pay only to the bank account written on it.`;

  return (
    <>
      <div className="print:hidden">
        <Link href="/crm/invoices" className="mb-3 flex w-fit items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> Invoices & Quotations</Link>

        <div className="mb-4 rounded-2xl border border-navy-100/70 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tabular text-sm font-bold text-navy-900">{d.number}</span>
            <DocStatus d={d} />
            {nextDue?.status === "overdue" && live && <Badge color="red">Overdue</Badge>}
            <span className="ml-auto text-xs text-slate-500">Responsible: <b className="text-navy-900">{a.nameOf(d.ownerId)}</b></span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-navy-50/60 py-2"><div className="text-[11px] text-slate-500">Total</div><div className="tabular text-sm font-bold">{pkr(t.total)}</div></div>
            <div className="rounded-xl bg-emerald-50 py-2"><div className="text-[11px] text-emerald-700">Paid</div><div className="tabular text-sm font-bold text-emerald-800">{pkr(t.paid)}</div></div>
            <div className="rounded-xl bg-amber-50 py-2"><div className="text-[11px] text-amber-700">{quote ? "Quotation" : "Balance"}</div><div className="tabular text-sm font-bold text-amber-800">{quote ? "—" : pkr(t.balance)}</div></div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => window.print()} data-keep><Printer size={14} /> Print / PDF</Button>
            <a href={`${waLink(d.customer.phone)}?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary"><MessageCircle size={14} /> WhatsApp message</Button></a>
            {canEditQuote && <Link href={`/crm/invoices/new?edit=${d.id}`}><Button size="sm" variant="secondary"><Pencil size={14} /> Edit</Button></Link>}
            {quote && d.status === "draft" && (mine || a.canPrice) && <Button size="sm" variant="secondary" onClick={() => b.setQuoteStatus(d.id, "sent")}><Send size={14} /> Mark as sent</Button>}
            {quote && (d.status === "draft" || d.status === "sent" || d.status === "accepted") && a.canMake && (
              <Button size="sm" onClick={() => { const nid = b.convert(d.id, a.me); if (nid) router.push(`/crm/invoices/${nid}`); }}><FileCheck2 size={14} /> Client agreed – make invoice</Button>
            )}
            {quote && (d.status === "draft" || d.status === "sent") && (mine || a.canPrice) && <Button size="sm" variant="secondary" onClick={() => b.setQuoteStatus(d.id, "declined")}><X size={14} /> Client declined</Button>}
            {quote && d.status === "converted" && d.linkedId && <Link href={`/crm/invoices/${d.linkedId}`}><Button size="sm" variant="secondary">Open invoice</Button></Link>}

            {live && a.canPay && t.balance > 0 && (
              <Button size="sm" onClick={() => setPay({ amount: nextDue?.left ?? t.balance, date: today, method: "Bank transfer", reference: "", bankId: d.bankId, proof: [], tried: false })}><Wallet size={14} /> Record payment</Button>
            )}
            {live && (mine || a.canPrice) && d.instalments.length === 1 && t.paid === 0 && !open(d.instalmentReq) && (
              <Button size="sm" variant="secondary" onClick={() => setInst({ reason: "", dates: [0, 1, 2].map((i) => addDays(today, i * b.settings.instalmentGapDays)), tried: false })}><CalendarClock size={14} /> Ask for 3 instalments</Button>
            )}
            {live && (mine || a.canPrice) && !open(d.cancelReq) && (
              <Button size="sm" variant="danger" onClick={() => setCancel({ reason: "", proof: [], tried: false })}><Ban size={14} /> Ask to cancel</Button>
            )}
          </div>
        </div>

        {(["cancel", "instalment"] as const).map((which) => {
          const req = which === "cancel" ? d.cancelReq : d.instalmentReq;
          if (!req) return null;
          const decide = a.canDecide(req);
          return (
            <div key={which} className={`mb-4 rounded-2xl p-4 ring-1 ${req.stage === "approved" ? "bg-emerald-50/60 ring-emerald-200" : req.stage === "rejected" ? "bg-slate-50 ring-slate-200" : "bg-amber-50/70 ring-amber-200"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-[13px] text-navy-900">{which === "cancel" ? "Cancellation request" : "Instalment request"}</b>
                <span className="text-xs text-slate-500">by {a.nameOf(req.byId)} · {fmtDt(req.at, today)}</span>
                <ApprovalTrail path={req.path} trail={req.trail} stage={req.stage} nameOf={a.nameOf} />
              </div>
              <p className="mt-1 text-[13px] text-navy-800">{req.reason}</p>
              {req.dates && <p className="mt-1 text-xs text-slate-600">Dates: {req.dates.map((x) => fmtDate(x)).join(" · ")}</p>}
              <AttachmentList files={req.proof} />
              {req.trail.filter((x) => x.note).map((x, i) => <p key={i} className="mt-1 text-xs text-slate-600"><b>{a.nameOf(x.byId)}:</b> {x.note}</p>)}
              {decide && (
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={() => b.decide(d.id, which, "approved", a.me)}><Check size={14} /> Approve</Button>
                  <Button size="sm" variant="secondary" onClick={() => setReject({ which, note: "" })}><X size={14} /> Reject</Button>
                </div>
              )}
            </div>
          );
        })}

        {!quote && d.payments.length > 0 && (
          <Card title={`Payments received (${d.payments.length})`} className="mb-4" bodyClass="p-0">
            <ul className="divide-y divide-navy-50">
              {d.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><Receipt size={15} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-navy-900">{pkr(p.amount)} · {p.method}</div>
                    <div className="text-xs text-slate-500">{fmtDate(p.date)} · {p.receiptNo}{p.reference ? ` · Ref ${p.reference}` : ""} · by {a.nameOf(p.byId)}</div>
                    <AttachmentList files={p.proof} />
                  </div>
                  <Link href={`/crm/invoices/${d.id}/receipt/${p.id}`}><Button size="sm" variant="secondary"><Printer size={13} /> Receipt</Button></Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <DocSheet d={d} s={b.settings} today={today} />

      {pay && (
        <Modal title={`Record payment – ${d.number}`} onClose={() => setPay(null)} footer={<>
          <Button variant="secondary" onClick={() => setPay(null)}>Cancel</Button>
          <Button onClick={() => {
            if (!(pay.amount > 0) || pay.amount > t.balance || !pay.date || pay.date > today) { setPay({ ...pay, tried: true }); return; }
            const pid = b.recordPayment(d.id, { amount: pay.amount, date: pay.date, method: pay.method, reference: pay.reference.trim(), bankId: pay.method === "Bank transfer" ? pay.bankId : undefined, byId: a.me, proof: pay.proof.length ? pay.proof : undefined });
            setPay(null);
            if (pid) router.push(`/crm/invoices/${d.id}/receipt/${pid}`);
          }}>Save & make receipt</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount (Rs) *" error={!pay.tried ? "" : !(pay.amount > 0) ? "Enter the amount" : pay.amount > t.balance ? `More than the balance (${pkr(t.balance)})` : ""} hint={`Balance ${pkr(t.balance)}`}>
              <Input type="number" min={1} value={pay.amount || ""} onChange={(e) => setPay({ ...pay, amount: Number(e.target.value) })} />
            </Field>
            <Field label="Date received *" error={pay.tried && pay.date > today ? "Can't be in the future" : ""}><Input type="date" max={today} value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} /></Field>
            <Field label="Method"><Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value as Payment["method"] })} options={METHODS} /></Field>
            {pay.method === "Bank transfer" && <Field label="Into account"><Select value={pay.bankId} onChange={(e) => setPay({ ...pay, bankId: e.target.value })} options={b.settings.banks.map((x) => ({ value: x.id, label: `${x.bankName} – ${x.number}` }))} /></Field>}
            <Field label="Reference / transaction ID" className="sm:col-span-2"><Input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} /></Field>
            <div className="sm:col-span-2"><div className="mb-1 text-xs font-semibold text-navy-700/80">Payment proof (screenshot)</div><AttachPicker files={pay.proof} onChange={(f) => setPay({ ...pay, proof: f })} /></div>
          </div>
          <p className="mt-3 text-xs text-slate-500">{a.nameOf(d.ownerId)} will be notified that the payment was received.</p>
        </Modal>
      )}

      {cancel && (
        <Modal title={`Ask to cancel ${d.number}`} onClose={() => setCancel(null)} footer={<>
          <Button variant="secondary" onClick={() => setCancel(null)}>Back</Button>
          <Button variant="danger" onClick={() => {
            if (cancel.reason.trim().length < 10) { setCancel({ ...cancel, tried: true }); return; }
            b.requestCancel(d.id, a.requester, cancel.reason.trim(), cancel.proof); setCancel(null);
          }}>Send request</Button>
        </>}>
          <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900">Invoices are never deleted. If approved, this invoice is marked <b>Cancelled</b> and removed from recoveries.{d.voucherCode ? " The voucher stays used." : ""}</p>
          <Field label="Why should it be cancelled? *" error={cancel.tried ? "Please explain (at least 10 characters)" : ""}>
            <Textarea rows={3} value={cancel.reason} placeholder="e.g. Client did not confirm the order – chat screenshot attached." onChange={(e) => setCancel({ ...cancel, reason: e.target.value })} />
          </Field>
          <div className="mt-3"><div className="mb-1 text-xs font-semibold text-navy-700/80">Proof (chat screenshot, email…)</div><AttachPicker files={cancel.proof} onChange={(f) => setCancel({ ...cancel, proof: f })} /></div>
        </Modal>
      )}

      {inst && (
        <Modal title="Ask for 3 instalments" onClose={() => setInst(null)} footer={<>
          <Button variant="secondary" onClick={() => setInst(null)}>Back</Button>
          <Button onClick={() => {
            if (!inst.reason.trim() || inst.dates.some((x, i) => !x || (i > 0 && x < inst.dates[i - 1]))) { setInst({ ...inst, tried: true }); return; }
            b.requestInstalments(d.id, a.requester, inst.reason.trim(), inst.dates); setInst(null);
          }}>Send for approval</Button>
        </>}>
          <p className="mb-3 text-[13px] text-slate-600">Same total ({pkr(t.total)}) split into 20% / 50% / 30%.</p>
          <div className="space-y-2">
            {[20, 50, 30].map((p, i) => (
              <div key={p} className="flex items-center gap-2 text-[13px]">
                <span className="w-32">Instalment {i + 1} ({p}%)</span>
                <span className="tabular w-24 text-right font-semibold">{pkr(Math.round((t.total * p) / 100))}</span>
                <Input type="date" className="!w-40" value={inst.dates[i]} onChange={(e) => setInst({ ...inst, dates: inst.dates.map((x, j) => (j === i ? e.target.value : x)) })} />
              </div>
            ))}
          </div>
          {inst.tried && inst.dates.some((x, i) => !x || (i > 0 && x < inst.dates[i - 1])) && <p className="mt-1 text-xs text-rose-600">Each date must be on or after the one before.</p>}
          <Field label="Why does the client need instalments? *" error={inst.tried && !inst.reason.trim() ? "Required" : ""} className="mt-3">
            <Textarea rows={2} value={inst.reason} onChange={(e) => setInst({ ...inst, reason: e.target.value })} />
          </Field>
        </Modal>
      )}

      {reject && (
        <Modal title="Reject request" onClose={() => setReject(null)} footer={<>
          <Button variant="secondary" onClick={() => setReject(null)}>Back</Button>
          <Button variant="danger" disabled={!reject.note.trim()} onClick={() => { b.decide(d.id, reject.which, "rejected", a.me, reject.note.trim()); setReject(null); }}>Reject</Button>
        </>}>
          <Field label="Reason *"><Textarea rows={3} value={reject.note} onChange={(e) => setReject({ ...reject, note: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  );
}
