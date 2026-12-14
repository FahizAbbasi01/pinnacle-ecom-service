"use client";

import { useRole } from "../role-context";
import { useHR } from "../hr-store";
import { useActor } from "../crm/common";
import { Badge } from "../ui";
import { useBilling } from "../billing-store";
import { canActOn } from "@/lib/approvals";
import {
  instalmentState, PAY_TERMS, totalsOf,
  type ApprovalReq, type BillDoc, type BillingSettings, type Payment,
} from "@/lib/billing-types";
import { fmtDate } from "@/lib/dates";
import { pkr } from "@/lib/format";

/** Who is using billing and what they may do. */
export function useBillingActor() {
  const r = useRole();
  const hr = useHR();
  const b = useBilling();
  const a = useActor();
  const pid = r.profile?.id;
  const lim = b?.settings.discount;
  const discountLimit = pid === "superadmin" ? 100 : !lim ? 0 : pid === "admin" ? lim.admin : pid === "supervisor" ? lim.supervisor : lim.staff;
  const requester = { id: a.me, supervisorId: hr?.employee(a.me)?.supervisorId, panel: r.role };
  return {
    ...a,
    discountLimit,
    requester,
    /** Can make quotations and invoices. */
    canMake: a.can("crm/invoices", 2),
    /** Can change prices and add lines that are not in the rate list. */
    canPrice: a.can("crm/invoices", 3),
    /** Records payments (Accounts, Admin, Super Admin). */
    canPay: a.can("crm/recoveries", 2) || a.can("crm/invoices", 3),
    seesDoc: (d: BillDoc) => a.inScope("crm/invoices", [d.ownerId, d.createdById]),
    /** Can this person approve the pending cancellation / instalment request? */
    canDecide: (req?: ApprovalReq) => !!req && canActOn(req.stage, { id: a.me, panel: r.role, canApprove: r.canApprove }, { id: req.byId, supervisorId: hr?.employee(req.byId)?.supervisorId }),
  };
}

export function DocStatus({ d }: { d: BillDoc }) {
  const m: Record<string, [Parameters<typeof Badge>[0]["color"], string]> = {
    draft: ["gray", "Draft"], sent: ["blue", "Sent to client"], accepted: ["green", "Accepted"], declined: ["red", "Declined"], converted: ["brand", "Invoiced"],
    unpaid: ["amber", "Unpaid"], partial: ["blue", "Partly paid"], paid: ["green", "Paid"], cancelled: ["red", "Cancelled"],
  };
  const [c, l] = m[d.status];
  return <Badge color={c}>{l}</Badge>;
}

/** Company letterhead used on quotations, invoices, receipts, slips and letters. */
export function Letterhead({ s, title, number, children }: { s: BillingSettings; title: string; number?: string; children?: React.ReactNode }) {
  const co = s.company;
  return (
    <div className="flex items-start justify-between gap-4 border-b-[3px] border-brand-600 pb-4">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-full.svg" alt={co.name} className="h-14 w-auto sm:h-16" />
      </div>
      <div className="text-right">
        <div className="text-xl font-extrabold tracking-wide text-navy-900 sm:text-2xl">{title}</div>
        {number && <div className="tabular text-sm font-bold text-brand-700">{number}</div>}
        <div className="mt-1 text-[11px] leading-snug text-slate-600">
          <div className="font-semibold text-navy-900">{co.name}</div>
          {co.address && <div>{co.address}</div>}
          {[co.phone, co.email].filter(Boolean).join(" · ") && <div>{[co.phone, co.email].filter(Boolean).join(" · ")}</div>}
          {[co.website, co.ntn && `NTN ${co.ntn}`].filter(Boolean).join(" · ") && <div>{[co.website, co.ntn && `NTN ${co.ntn}`].filter(Boolean).join(" · ")}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

/** Paper look on screen, plain A4 on print. */
export function Paper({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`mx-auto w-full max-w-[820px] rounded-2xl bg-white p-5 text-navy-900 shadow-sm ring-1 ring-navy-100 sm:p-10 print:max-w-none print:rounded-none print:p-0 print:shadow-none print:ring-0 ${className}`}>
      {children}
    </div>
  );
}

/** The quotation / invoice itself (page 1) and the Terms & Conditions (page 2). */
export function DocSheet({ d, s, today }: { d: BillDoc; s: BillingSettings; today: string }) {
  const b = useBilling();
  const { nameOf } = useActor();
  const t = totalsOf(d);
  const bank = b?.bank(d.bankId);
  const quote = d.kind === "quotation";
  const plan = instalmentState(d, today);
  const terms = Array.from(new Set(d.items.map((i) => i.terms)));
  return (
    <>
      <Paper>
        <Letterhead s={s} title={quote ? "QUOTATION" : "INVOICE"} number={d.number} />
        {d.status === "cancelled" && <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-center text-sm font-bold uppercase tracking-widest text-rose-700 ring-1 ring-rose-200">Cancelled</div>}
        <div className="mt-5 grid gap-4 text-[13px] sm:grid-cols-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-brand-700">{quote ? "Prepared for" : "Bill to"}</div>
            <div className="mt-1 text-[15px] font-bold">{d.customer.name}</div>
            {d.customer.business && <div>{d.customer.business}</div>}
            <div>{d.customer.phone}</div>
            <div>{[d.customer.address, d.customer.city].filter(Boolean).join(", ")}</div>
          </div>
          <div className="sm:text-right">
            <table className="ml-auto text-[13px]">
              <tbody>
                <tr><td className="pr-4 text-slate-500">Date</td><td className="font-semibold">{fmtDate(d.date)}</td></tr>
                <tr><td className="pr-4 text-slate-500">{quote ? "Valid until" : "Due date"}</td><td className="font-semibold">{fmtDate(d.dueDate)}</td></tr>
                <tr><td className="pr-4 text-slate-500">Prepared by</td><td className="font-semibold">{nameOf(d.createdById)}</td></tr>
                {d.linkedId && b?.get(d.linkedId) && <tr><td className="pr-4 text-slate-500">{quote ? "Invoice" : "Quotation"}</td><td className="font-semibold">{b.get(d.linkedId)!.number}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <table className="mt-5 w-full text-[13px]">
          <thead>
            <tr className="bg-navy-900 text-left text-[11px] uppercase tracking-wider text-white">
              <th className="rounded-l-md px-2 py-2 font-semibold">#</th>
              <th className="px-2 py-2 font-semibold">Service</th>
              <th className="px-2 py-2 text-right font-semibold">Qty</th>
              <th className="px-2 py-2 text-right font-semibold">Rate</th>
              <th className="rounded-r-md px-2 py-2 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {d.items.map((i, n) => (
              <tr key={i.id} className="border-b border-navy-50 align-top">
                <td className="px-2 py-2 text-slate-500">{n + 1}</td>
                <td className="px-2 py-2">
                  <div className="font-semibold">{i.name}</div>
                  {i.description && <div className="whitespace-pre-line text-[11px] text-slate-500">{i.description}</div>}
                </td>
                <td className="tabular px-2 py-2 text-right">{i.qty} <span className="text-[10px] text-slate-400">{i.unit !== "one-time" ? i.unit.replace("per ", "") : ""}</span></td>
                <td className="tabular px-2 py-2 text-right">{pkr(i.rate)}</td>
                <td className="tabular px-2 py-2 text-right font-semibold">{pkr(i.qty * i.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="text-[12px] sm:max-w-[55%]">
            {bank && (
              <div className="rounded-xl bg-navy-50/60 p-3 ring-1 ring-navy-100">
                <div className="text-[11px] font-bold uppercase tracking-wider text-brand-700">Pay to this account only</div>
                <div className="mt-1 font-semibold">{bank.bankName}</div>
                <div>Title: {bank.title}</div>
                <div>Account #: <span className="tabular">{bank.number}</span></div>
                {bank.iban && <div>IBAN: <span className="tabular">{bank.iban}</span></div>}
              </div>
            )}
            {d.notes && <p className="mt-3 whitespace-pre-line text-slate-600"><b className="text-navy-900">Note:</b> {d.notes}</p>}
          </div>
          <table className="text-[13px] sm:min-w-[260px]">
            <tbody>
              <tr><td className="py-0.5 pr-6 text-slate-500">Subtotal</td><td className="tabular text-right">{pkr(t.subtotal)}</td></tr>
              {t.discount > 0 && <tr><td className="py-0.5 pr-6 text-slate-500">Discount ({d.discountPercent}%)</td><td className="tabular text-right">− {pkr(t.discount)}</td></tr>}
              {t.voucher > 0 && <tr><td className="py-0.5 pr-6 text-slate-500">Voucher {d.voucherCode}</td><td className="tabular text-right">− {pkr(t.voucher)}</td></tr>}
              {t.tax > 0 && <tr><td className="py-0.5 pr-6 text-slate-500">{s.taxLabel} ({d.taxPercent}%)</td><td className="tabular text-right">{pkr(t.tax)}</td></tr>}
              <tr className="border-t-2 border-navy-900"><td className="pt-1.5 pr-6 text-[15px] font-bold">Total</td><td className="tabular pt-1.5 text-right text-[15px] font-extrabold">{pkr(t.total)}</td></tr>
              {!quote && t.paid > 0 && <>
                <tr><td className="py-0.5 pr-6 text-slate-500">Paid</td><td className="tabular text-right text-emerald-700">{pkr(t.paid)}</td></tr>
                <tr><td className="py-0.5 pr-6 font-semibold">Balance due</td><td className="tabular text-right font-bold">{pkr(t.balance)}</td></tr>
              </>}
            </tbody>
          </table>
        </div>

        <div className="mt-5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-brand-700">Payment terms</div>
          {quote ? (
            <ul className="mt-1 list-disc pl-5 text-[12px] text-slate-700">{terms.map((x) => <li key={x}>{PAY_TERMS[x].label}</li>)}</ul>
          ) : (
            <table className="mt-1 w-full text-[12px]">
              <tbody>
                {plan.map((p) => (
                  <tr key={p.no} className="border-b border-navy-50">
                    <td className="py-1 pr-2">{plan.length > 1 ? `Instalment ${p.no}` : "Payment"} – {p.label}</td>
                    <td className="py-1 pr-2 text-right text-slate-500">{p.percent}%</td>
                    <td className="tabular py-1 pr-2 text-right">{pkr(p.amount)}</td>
                    <td className="py-1 pr-2 text-right text-slate-500">due {fmtDate(p.dueDate)}</td>
                    <td className="py-1 text-right">{p.status === "paid" ? <span className="font-semibold text-emerald-700">Paid</span> : p.status === "partial" ? <span className="text-sky-700">Part paid</span> : p.status === "overdue" ? <span className="font-semibold text-rose-600">Overdue</span> : <span className="text-slate-400">Due</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-10 text-[11px] text-slate-500">
          <div className="border-t border-navy-200 pt-1">Prepared by: {nameOf(d.createdById)}</div>
          <div className="border-t border-navy-200 pt-1 text-right">{quote ? "Client acceptance (sign & date)" : "Authorised signature"}</div>
        </div>
        <div className="mt-6 text-center text-[11px] italic text-brand-700">{s.company.name} — {s.company.tagline}</div>
      </Paper>

      <Paper className="mt-4 print:mt-0 print:break-before-page">
        <Letterhead s={s} title="TERMS & CONDITIONS" number={d.number} />
        <TermsText text={s.terms} />
        <div className="mt-6 text-center text-[11px] italic text-brand-700">{s.company.name} — {s.company.tagline}</div>
      </Paper>
    </>
  );
}

/** Renders the plain-text T&C: "1. Heading", "- point", "  - sub point". */
export function TermsText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="mt-4 space-y-1 text-[11.5px] leading-snug text-slate-700">
      {lines.map((l, i) => {
        const t = l.trim();
        if (!t) return <div key={i} className="h-1.5" />;
        if (/^\d+\./.test(t)) return <div key={i} className="pt-1.5 text-[12.5px] font-bold text-navy-900">{t}</div>;
        if (/^-\s/.test(t)) {
          const sub = /^\s{2,}-/.test(l);
          return <div key={i} className={`flex gap-2 ${sub ? "pl-8" : "pl-3"}`}><span className="text-brand-600">{sub ? "◦" : "•"}</span><span>{t.slice(2)}</span></div>;
        }
        return <div key={i}>{t}</div>;
      })}
    </div>
  );
}

/** Payment receipt (half A4). */
export function ReceiptSheet({ d, p, s }: { d: BillDoc; p: Payment; s: BillingSettings }) {
  const b = useBilling();
  const { nameOf } = useActor();
  const t = totalsOf({ ...d, payments: d.payments.filter((x) => x.at <= p.at) });
  const bank = p.bankId ? b?.bank(p.bankId) : undefined;
  return (
    <Paper>
      <Letterhead s={s} title="PAYMENT RECEIPT" number={p.receiptNo} />
      <div className="mt-5 grid gap-4 text-[13px] sm:grid-cols-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-brand-700">Received from</div>
          <div className="mt-1 text-[15px] font-bold">{d.customer.name}</div>
          {d.customer.business && <div>{d.customer.business}</div>}
          <div>{d.customer.phone}</div>
        </div>
        <table className="text-[13px] sm:ml-auto">
          <tbody>
            <tr><td className="pr-4 text-slate-500">Date received</td><td className="font-semibold">{fmtDate(p.date)}</td></tr>
            <tr><td className="pr-4 text-slate-500">Against invoice</td><td className="font-semibold">{d.number}</td></tr>
            <tr><td className="pr-4 text-slate-500">Method</td><td className="font-semibold">{p.method}</td></tr>
            {p.reference && <tr><td className="pr-4 text-slate-500">Reference</td><td className="font-semibold">{p.reference}</td></tr>}
            {bank && <tr><td className="pr-4 text-slate-500">Into account</td><td className="font-semibold">{bank.bankName} {bank.number}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-6 flex items-center justify-between rounded-xl bg-emerald-50 px-5 py-4 ring-1 ring-emerald-200">
        <span className="text-sm font-semibold text-emerald-800">Amount received</span>
        <span className="tabular text-2xl font-extrabold text-emerald-800">{pkr(p.amount)}</span>
      </div>
      <table className="mt-4 w-full text-[13px]">
        <tbody>
          <tr><td className="py-0.5 text-slate-500">Invoice total</td><td className="tabular text-right">{pkr(t.total)}</td></tr>
          <tr><td className="py-0.5 text-slate-500">Paid so far (including this)</td><td className="tabular text-right">{pkr(t.paid)}</td></tr>
          <tr className="font-bold"><td className="py-0.5">Balance remaining</td><td className="tabular text-right">{pkr(Math.max(0, t.total - t.paid))}</td></tr>
        </tbody>
      </table>
      <div className="mt-10 grid grid-cols-2 gap-10 text-[11px] text-slate-500">
        <div className="border-t border-navy-200 pt-1">Received by: {nameOf(p.byId)}</div>
        <div className="border-t border-navy-200 pt-1 text-right">Authorised signature</div>
      </div>
      <p className="mt-4 text-center text-[11px] text-slate-500">This receipt confirms payment received. As per our terms, payments are non-refundable except under the company refund policy.</p>
      <div className="mt-3 text-center text-[11px] italic text-brand-700">{s.company.name} — {s.company.tagline}</div>
    </Paper>
  );
}
