/**
 * BILLING (Phase 4)
 * Quotations, invoices, instalments, payments & receipts, discount vouchers,
 * the notice board and billing settings (company, bank accounts, tax, T&C, limits).
 * Maps to tables later: billing_settings, bank_accounts, documents, document_items,
 * instalments, payments, vouchers, notices.
 */
import type { ApprovalStep, RequestStage, TrailEntry } from "./hr-types";
import type { Chain, Service } from "./office-types";
import type { Attachment } from "./request-types";

/* ───────────── Payment terms (from the company T&C) ───────────── */

export type PayTerms = "split_20_50_30" | "advance_100" | "plan";

export const PAY_TERMS: Record<PayTerms, { label: string; short: string }> = {
  split_20_50_30: { label: "3 instalments: 20% advance · 50% mid-project · 30% before handover", short: "20 / 50 / 30" },
  advance_100: { label: "100% advance before the service starts", short: "100% advance" },
  plan: { label: "As per the selected plan (written on the invoice)", short: "As per plan" },
};

/** Payment terms of a service. Older services without a setting get one from their category. */
export function termsOf(s: Pick<Service, "category" | "unit"> & { payTerms?: PayTerms }): PayTerms {
  if (s.payTerms) return s.payTerms;
  const c = s.category.toLowerCase();
  if (/website|development|store|shopify/.test(c)) return "split_20_50_30";
  if (/marketing|retainer|management/.test(c) || s.unit === "per month") return "plan";
  return "advance_100";
}

export const SPLIT = [
  { no: 1, percent: 20, label: "Advance – before work starts" },
  { no: 2, percent: 50, label: "Mid-project" },
  { no: 3, percent: 30, label: "Final – before handover" },
];

/* ───────────── Settings ───────────── */

export interface BankAccount {
  id: string;
  bankName: string;
  title: string;
  number: string;
  iban: string;
  primary: boolean;
}

/** Discount limits by level. Super Admin has no limit. */
export interface DiscountLimits {
  staff: number;
  supervisor: number;
  admin: number;
}

export interface BillingSettings {
  company: { name: string; tagline: string; address: string; phone: string; email: string; website: string; ntn: string };
  banks: BankAccount[];
  taxPercent: number;
  taxLabel: string;
  terms: string;
  discount: DiscountLimits;
  voucherValidityDays: number;
  /** Who approves cancelling an invoice (invoices are never deleted). */
  cancelChain: Chain;
  /** Who approves turning an invoice into instalments (services with 20/50/30 terms get them automatically). */
  instalmentChain: Chain;
  /** Days between instalment due dates (sales can change each date). */
  instalmentGapDays: number;
  /** Quotations stay valid for this many days. */
  quotationValidDays: number;
  updatedAt: string;
  updatedBy: string;
}

export const DEFAULT_TERMS = `1. Development & Digital Services
- All Development and Digital Services, including Shopify Store Development, E-Commerce Store Development, Website Development and other related services, shall be payable in three instalments:
  - 20% Advance Payment: Before commencement of the project.
  - 50% Mid-Project Payment: During the project development phase.
  - 30% Final Payment: Upon project completion and before final handover/delivery.
- Work will commence upon receipt of the advance payment.

2. Fixed & One-Time Services
- Charges for fixed and one-time services, including Product Listing and other similar services, shall be payable 100% in advance before the service begins.

3. Consultation Services
- All consultation services shall be charged and paid 100% in advance before the consultation session is scheduled or provided.

4. Marketing Services
- Marketing service charges shall depend on the type, scope, duration and selected plan of the digital marketing services.
- Applicable charges and payment arrangements will be communicated through the respective invoice or agreed service plan.

5. Payment & Refund Policy
- All payments are strictly NON-REFUNDABLE, except in specific cases approved by the company under its refund policy.
- Refund requests must be supported by valid proof and required documentation. Approval is subject to company verification and eligibility criteria.
- Approved refunds will be processed within 25 working days after approval and submission of all required documents.
- All payments must be made exclusively to the official bank account mentioned on the invoice. Payment receipts must be submitted for confirmation.
- Payment of the complete invoiced amount is mandatory as per the agreed payment terms.

6. Discount & Promotional Vouchers
- All discount and promotional vouchers are valid for one-time use only.
- Once a voucher has been applied to an invoice or transaction, it cannot be reused, even if the associated payment is not completed or the transaction remains unpaid.
- Vouchers cannot be transferred, exchanged or redeemed for cash.

7. Payment Confirmation
- Services, project timelines and deliverables will be processed according to the agreed payment schedule and service scope.
- Any delay in payment may result in a delay, suspension or postponement of the respective services.

8. Additional Terms & Conditions
- All other applicable company policies, including the company's financial Terms & Conditions, shall also apply.
- For further information, payment-related queries or clarification, customers may contact the company's official helpline or authorized representative.`;

/* ───────────── Quotations & invoices ───────────── */

export interface LineItem {
  id: string;
  serviceId?: string;
  name: string;
  description: string;
  qty: number;
  rate: number;
  unit: string;
  terms: PayTerms;
}

export interface Customer {
  clientId?: string;
  name: string;
  phone: string;
  city: string;
  business?: string;
  address?: string;
}

export interface Instalment {
  no: number;
  label: string;
  percent: number;
  amount: number;
  dueDate: string;
}

export interface Payment {
  id: string;
  receiptNo: string;
  at: string; // YYYY-MM-DD HH:mm
  date: string; // date received
  amount: number;
  method: "Bank transfer" | "Cash" | "Cheque" | "Online wallet";
  reference: string;
  bankId?: string;
  byId: string;
  proof?: Attachment[];
}

export interface ApprovalReq {
  stage: RequestStage;
  path: ApprovalStep[];
  trail: TrailEntry[];
  byId: string;
  at: string;
  reason: string;
  proof?: Attachment[];
  /** Instalment request: the proposed dates. */
  dates?: string[];
}

export type QuoteStatus = "draft" | "sent" | "accepted" | "declined" | "converted";
export type InvoiceStatus = "unpaid" | "partial" | "paid" | "cancelled";

export interface BillDoc {
  id: string;
  kind: "quotation" | "invoice";
  number: string;
  date: string;
  /** Quotation: valid until. Invoice: final due date. */
  dueDate: string;
  customer: Customer;
  items: LineItem[];
  discountPercent: number;
  voucherCode?: string;
  voucherAmount: number;
  taxPercent: number;
  bankId: string;
  notes: string;
  createdById: string;
  /** Responsible for recovery (the person who made it). */
  ownerId: string;
  createdAt: string;
  status: QuoteStatus | InvoiceStatus;
  /** Invoice made from this quotation / quotation this invoice came from. */
  linkedId?: string;
  instalments: Instalment[];
  payments: Payment[];
  cancelReq?: ApprovalReq;
  instalmentReq?: ApprovalReq;
}

export interface Totals {
  subtotal: number;
  discount: number;
  voucher: number;
  taxable: number;
  tax: number;
  total: number;
  paid: number;
  balance: number;
}

const r0 = (n: number) => Math.round(n);

export function totalsOf(d: Pick<BillDoc, "items" | "discountPercent" | "voucherAmount" | "taxPercent" | "payments">): Totals {
  const subtotal = r0(d.items.reduce((s, i) => s + i.qty * i.rate, 0));
  const discount = r0((subtotal * (d.discountPercent || 0)) / 100);
  const voucher = Math.min(r0(d.voucherAmount || 0), subtotal - discount);
  const taxable = Math.max(0, subtotal - discount - voucher);
  const tax = r0((taxable * (d.taxPercent || 0)) / 100);
  const total = taxable + tax;
  const paid = r0(d.payments.reduce((s, p) => s + p.amount, 0));
  return { subtotal, discount, voucher, taxable, tax, total, paid, balance: Math.max(0, total - paid) };
}

/**
 * Instalments. Development services (20/50/30 terms) are split; everything else on the
 * same invoice is paid in full with the first instalment, as the T&C says.
 * force = split the whole invoice (an approved instalment request).
 */
export function planFor(items: LineItem[], total: number, date: string, gapDays: number, addDays: (d: string, n: number) => string, force = false): Instalment[] {
  const sub = items.reduce((s, i) => s + i.qty * i.rate, 0);
  const splitSub = force ? sub : items.filter((i) => i.terms === "split_20_50_30").reduce((s, i) => s + i.qty * i.rate, 0);
  if (!splitSub || !sub) return [{ no: 1, label: "Full payment – in advance", percent: 100, amount: total, dueDate: date }];
  const splitTotal = r0((total * splitSub) / sub);
  const upfront = total - splitTotal;
  let left = total;
  return SPLIT.map((s, i) => {
    const amount = i === SPLIT.length - 1 ? left : r0((splitTotal * s.percent) / 100) + (i === 0 ? upfront : 0);
    left -= amount;
    const label = i === 0 && upfront > 0 ? `${s.label} (incl. one-time services in full)` : s.label;
    return { no: s.no, label, percent: Math.round((amount / total) * 100), amount, dueDate: addDays(date, i * gapDays) };
  });
}

/** How much of each instalment is paid (payments fill instalments in order). */
export function instalmentState(d: BillDoc, today: string) {
  let paid = d.payments.reduce((s, p) => s + p.amount, 0);
  return d.instalments.map((ins) => {
    const covered = Math.min(paid, ins.amount);
    paid -= covered;
    const status = covered >= ins.amount ? "paid" : covered > 0 ? "partial" : ins.dueDate < today ? "overdue" : "due";
    return { ...ins, paid: covered, left: ins.amount - covered, status: status as "paid" | "partial" | "overdue" | "due" };
  });
}

/* ───────────── Vouchers ───────────── */

export type VoucherStatus = "active" | "used" | "expired" | "cancelled";

export interface Voucher {
  code: string;
  customerName: string;
  phone: string;
  type: "percent" | "value";
  value: number;
  purpose: string;
  validUntil: string;
  createdById: string;
  createdAt: string;
  status: "active" | "used" | "cancelled";
  usedOn?: string; // invoice number
  usedAt?: string;
}

export function voucherStatus(v: Voucher, today: string): VoucherStatus {
  if (v.status !== "active") return v.status;
  return v.validUntil < today ? "expired" : "active";
}

/* ───────────── Notice board ───────────── */

export interface Notice {
  id: string;
  title: string;
  body: string;
  at: string;
  byId: string;
  pinned: boolean;
  important: boolean;
}
