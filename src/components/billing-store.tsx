"use client";

/**
 * BILLING STORE (sample mode)
 * Settings, quotations, invoices, payments, vouchers and the notice board.
 * Saved in this browser until the database is connected.
 * Rules: invoices are never deleted – only cancelled after approval.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_TERMS, planFor, totalsOf, voucherStatus,
  type ApprovalReq, type BillDoc, type BillingSettings, type Notice, type Payment, type Voucher,
} from "@/lib/billing-types";
import type { Role } from "@/lib/roles";
import type { Attachment } from "@/lib/request-types";
import { firstStage, nextStage, pathFor, STEP_LABEL, targetFor } from "@/lib/approvals";
import { addDays, dt, ymd } from "@/lib/dates";
import { seedClients } from "@/lib/crm-seed";
import { pkr } from "@/lib/format";
import { useRole } from "./role-context";
import { useOffice } from "./office-store";
import { loadStoreState, persistStoreState, resetStoreState, subscribeStoreState } from "@/lib/remote-store";

const KEY = "pinnacle.billing.v2";

type Seq = { QT: number; INV: number; RCPT: number; NT: number };
type State = { settings: BillingSettings; sampleBanks: boolean; docs: BillDoc[]; vouchers: Voucher[]; notices: Notice[]; seq: Seq };

export type Requester = { id: string; supervisorId?: string; panel: Role };
export type NewDoc = Omit<BillDoc, "id" | "number" | "createdAt" | "status" | "instalments" | "payments" | "cancelReq" | "instalmentReq">;

function defaultSettings(at: string): BillingSettings {
  return {
    company: {
      name: "Pinnacle Ecom Services SMC Pvt. Ltd",
      tagline: "Your Trusted Partner in E-Commerce & Digital Solutions.",
      address: "Lahore, Pakistan",
      phone: "",
      email: "",
      website: "",
      ntn: "",
    },
    banks: [
      { id: "B1", bankName: "Meezan Bank", title: "Pinnacle Ecom Services SMC Pvt. Ltd", number: "0000-0000000000", iban: "PK00MEZN0000000000000000", primary: true },
      { id: "B2", bankName: "HBL", title: "Pinnacle Ecom Services SMC Pvt. Ltd", number: "0000-00000000-00", iban: "PK00HABB0000000000000000", primary: false },
    ],
    taxPercent: 0,
    taxLabel: "Sales tax",
    terms: DEFAULT_TERMS,
    discount: { staff: 10, supervisor: 10, admin: 20 },
    voucherValidityDays: 30,
    cancelChain: "sup_admin_sa",
    instalmentChain: "sup_admin",
    instalmentGapDays: 30,
    quotationValidDays: 15,
    updatedAt: at,
    updatedBy: "E01",
  };
}

const yr = (d: string) => d.slice(0, 4);
const pad = (n: number, w = 4) => String(n).padStart(w, "0");

function seed(now: Date): State {
  const today = ymd(now);
  const settings = defaultSettings(dt(now));
  const c = seedClients(now);
  const cust = (i: number) => ({ clientId: c[i].id, name: c[i].name, phone: c[i].phone, city: c[i].city, business: c[i].businessName, address: c[i].businessAddress });
  const item = (id: string, serviceId: string, name: string, description: string, qty: number, rate: number, unit: string, terms: BillDoc["items"][number]["terms"]) =>
    ({ id, serviceId, name, description, qty, rate, unit, terms });
  const base = (o: Partial<BillDoc> & Pick<BillDoc, "id" | "kind" | "number" | "date" | "customer" | "items" | "createdById" | "status">): BillDoc => ({
    dueDate: o.date, discountPercent: 0, voucherAmount: 0, taxPercent: 0, bankId: "B1", notes: "", ownerId: o.createdById,
    createdAt: `${o.date}T11:00`, instalments: [], payments: [], ...o,
  });
  const withPlan = (d: BillDoc): BillDoc => {
    const instalments = planFor(d.items, totalsOf(d).total, d.date, settings.instalmentGapDays, addDays);
    return { ...d, instalments, dueDate: instalments[instalments.length - 1].dueDate };
  };
  const pay = (n: number, date: string, amount: number, byId = "E06"): Payment =>
    ({ id: `P${n}`, receiptNo: `RCPT-${yr(date)}-${pad(n)}`, at: `${date}T15:00`, date, amount, method: "Bank transfer", reference: `TRX${880000 + n}`, bankId: "B1", byId });

  const d1 = withPlan(base({
    id: "D1", kind: "invoice", number: `INV-${yr(today)}-0001`, date: addDays(today, -40), createdById: "E07", status: "partial",
    customer: cust(0), items: [item("i1", "S3", "Shopify website", "Theme setup, 50 products, payment and courier integration", 1, 120000, "one-time", "split_20_50_30")],
  }));
  d1.payments = [pay(1, addDays(today, -39), 24000)];
  const d2 = withPlan(base({
    id: "D2", kind: "invoice", number: `INV-${yr(today)}-0002`, date: addDays(today, -12), createdById: "E05", status: "paid",
    customer: cust(1), items: [item("i2", "S5", "Product listing", "Title, description, 5 photos", 40, 250, "per listing", "advance_100")],
  }));
  d2.payments = [pay(2, addDays(today, -11), 10000)];
  const d3 = withPlan(base({
    id: "D3", kind: "invoice", number: `INV-${yr(today)}-0003`, date: addDays(today, -9), createdById: "E11", status: "unpaid",
    customer: cust(2), items: [item("i3", "S1", "Daraz store setup", "Store creation, branding, first 20 listings", 1, 35000, "one-time", "advance_100")],
    voucherCode: "PV-2M8XD", voucherAmount: 1750,
  }));
  const d4 = withPlan(base({
    id: "D4", kind: "invoice", number: `INV-${yr(today)}-0004`, date: addDays(today, -3), createdById: "E07", status: "unpaid",
    customer: cust(3), items: [item("i4", "S9", "Social media ads management", "Ad spend not included", 1, 20000, "per month", "plan")],
  }));
  d4.cancelReq = {
    stage: "pending_admin", path: ["pending_sup", "pending_admin", "pending_sa"], byId: "E07", at: `${addDays(today, -1)}T12:10`,
    reason: "Client changed plan and asked for a new invoice with Silver package.", trail: [{ step: "pending_sup", byId: "E03", at: `${addDays(today, -1)}T15:30`, decision: "approved", note: "Confirmed with client on call." }],
  };
  const q1 = base({
    id: "D5", kind: "quotation", number: `QT-${yr(today)}-0001`, date: addDays(today, -2), dueDate: addDays(today, 13), createdById: "E07", status: "sent",
    customer: cust(4), items: [
      item("i5", "S2", "Amazon seller onboarding", "Account approval support and first 30 listings", 1, 85000, "one-time", "advance_100"),
      item("i6", "S7", "Account management – Silver", "1 marketplace, 50 SKUs", 3, 25000, "per month", "plan"),
    ],
  });
  const q2 = base({
    id: "D6", kind: "quotation", number: `QT-${yr(today)}-0002`, date: today, dueDate: addDays(today, 15), createdById: "E05", status: "draft",
    customer: cust(5), items: [item("i7", "S4", "Brand store design", "", 1, 45000, "one-time", "split_20_50_30")], discountPercent: 10,
  });

  const vouchers: Voucher[] = [
    { code: "PV-7K3Q9", customerName: c[6].name, phone: c[6].phone, type: "percent", value: 10, purpose: "Eid offer", validUntil: addDays(today, 20), createdById: "E07", createdAt: `${addDays(today, -4)}T10:00`, status: "active" },
    { code: "PV-2M8XD", customerName: c[2].name, phone: c[2].phone, type: "percent", value: 5, purpose: "Returning client", validUntil: addDays(today, 5), createdById: "E11", createdAt: `${addDays(today, -10)}T13:00`, status: "used", usedOn: d3.number, usedAt: `${d3.date}T11:00` },
    { code: "PV-9H4TR", customerName: c[7].name, phone: c[7].phone, type: "percent", value: 10, purpose: "Referral", validUntil: addDays(today, -2), createdById: "E05", createdAt: `${addDays(today, -40)}T16:00`, status: "active" },
  ];

  const notices: Notice[] = [
    { id: "N2", title: "Office closed on 25 December", body: "The office will remain closed on Friday, 25 December for Quaid-e-Azam Day. Work resumes on Saturday.", at: `${addDays(today, -1)}T10:00`, byId: "E02", pinned: true, important: true },
    { id: "N1", title: "New Requests & Approvals section", body: "Please send all internal requests (advance, purchases, approvals) through Requests & Approvals in the portal, not on WhatsApp.", at: `${addDays(today, -3)}T09:30`, byId: "E01", pinned: false, important: false },
  ];
  return { settings, sampleBanks: true, docs: [q2, q1, d4, d3, d2, d1], vouchers, notices, seq: { QT: 3, INV: 5, RCPT: 3, NT: 3 } };
}

type Ctx = {
  settings: BillingSettings;
  sampleBanks: boolean;
  docs: BillDoc[];
  vouchers: Voucher[];
  notices: Notice[];
  get: (id: string) => BillDoc | undefined;
  bank: (id?: string) => BillingSettings["banks"][number] | undefined;
  saveSettings: (s: BillingSettings, by: string) => void;
  /** dates: optional due dates for each instalment (invoice only). */
  create: (d: NewDoc, by: string, dates?: string[]) => string;
  updateQuote: (id: string, patch: Partial<BillDoc>) => void;
  setQuoteStatus: (id: string, status: "draft" | "sent" | "accepted" | "declined") => void;
  convert: (quoteId: string, by: string) => string | null;
  recordPayment: (id: string, p: Omit<Payment, "id" | "receiptNo" | "at">) => string;
  requestCancel: (id: string, who: Requester, reason: string, proof: Attachment[]) => void;
  requestInstalments: (id: string, who: Requester, reason: string, dates: string[]) => void;
  decide: (id: string, which: "cancel" | "instalment", decision: "approved" | "rejected", byId: string, note?: string) => void;
  findVoucher: (code: string) => Voucher | undefined;
  createVoucher: (v: Omit<Voucher, "code" | "createdAt" | "status">) => string;
  cancelVoucher: (code: string) => void;
  /** Super Admin only: delete a voucher (kept in the audit history). */
  deleteVoucher: (code: string) => void;
  postNotice: (n: Omit<Notice, "id" | "at">) => void;
  updateNotice: (id: string, patch: Partial<Notice>) => void;
  deleteNotice: (id: string) => void;
  reset: () => void;
};

const BillingContext = createContext<Ctx | null>(null);

export function BillingProvider({ children }: { children: React.ReactNode }) {
  const { now, ready, remoteMode, emptyStart, sessionId } = useRole();
  const office = useOffice();
  const [state, setState] = useState<State | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!ready || !now) return;
    if (remoteMode && !sessionId) {
      setState(null);
      setHydrated(false);
      return;
    }
    if (hydrated) return;
    let active = true;
    (async () => {
      const s = await loadStoreState<State>("billing", KEY, remoteMode);
      if (!active) return;
      setState(s ?? (remoteMode && emptyStart ? (() => { const f = seed(now); return { ...f, settings: { ...f.settings, banks: [] }, sampleBanks: false, docs: [], vouchers: [], notices: [], seq: { QT: 1, INV: 1, RCPT: 1, NT: 1 } }; })() : seed(now)));
      setHydrated(true);
    })();
    return () => { active = false; };
  }, [ready, now, remoteMode, sessionId, hydrated]);

  useEffect(() => {
    if (!hydrated || !state || !ready) return;
    if (remoteMode && !sessionId) return;
    persistStoreState("billing", KEY, state, remoteMode, (server, sent) => setState((cur) => (cur === sent ? server : cur)));
  }, [hydrated, state, ready, remoteMode, sessionId]);

  // Pick up changes made by other people without a manual refresh.
  useEffect(() => {
    if (!hydrated || !remoteMode || !sessionId) return;
    return subscribeStoreState<State>("billing", remoteMode, (data) => setState(data));
  }, [hydrated, remoteMode, sessionId]);

  const update = useCallback((fn: (s: State) => State) => setState((s) => (s ? fn(s) : s)), []);

  const value = useMemo<Ctx | null>(() => {
    if (!state) return null;
    const s = state;
    const today = ymd(new Date());
    const nowDt = () => dt(new Date());
    const find = (id: string) => s.docs.find((d) => d.id === id);
    const notify = (to: string, text: string, href: string) => office?.notify({ to, text, href, kind: "billing" });
    const patch = (id: string, fn: (d: BillDoc) => BillDoc) => update((st) => ({ ...st, docs: st.docs.map((d) => (d.id === id ? fn(d) : d)) }));
    const statusAfterPay = (d: BillDoc): BillDoc["status"] => {
      const t = totalsOf(d);
      return t.paid >= t.total ? "paid" : t.paid > 0 ? "partial" : "unpaid";
    };
    const useVoucher = (st: State, code: string | undefined, number: string): Voucher[] =>
      code ? st.vouchers.map((v) => (v.code === code ? { ...v, status: "used" as const, usedOn: number, usedAt: nowDt() } : v)) : st.vouchers;
    const makeInvoice = (st: State, d: NewDoc, by: string, id: string, dates?: string[]): { st: State; inv: BillDoc } => {
      const number = `INV-${yr(d.date)}-${pad(st.seq.INV)}`;
      const t = totalsOf({ ...d, payments: [] });
      const inv: BillDoc = {
        ...d, id, kind: "invoice", number, createdAt: nowDt(), status: "unpaid", payments: [],
        instalments: planFor(d.items, t.total, d.date, st.settings.instalmentGapDays, addDays).map((p, i) => ({ ...p, dueDate: dates?.[i] || p.dueDate })),
        createdById: by,
      };
      inv.dueDate = inv.instalments[inv.instalments.length - 1].dueDate;
      return { inv, st: { ...st, docs: [inv, ...st.docs], vouchers: useVoucher(st, d.voucherCode, number), seq: { ...st.seq, INV: st.seq.INV + 1 } } };
    };
    const startReq = (d: BillDoc, which: "cancel" | "instalment", who: Requester, reason: string, extra: Partial<ApprovalReq>) => {
      const chain = which === "cancel" ? s.settings.cancelChain : s.settings.instalmentChain;
      const path = pathFor(chain, { hasSupervisor: !!who.supervisorId, requesterPanel: who.panel });
      const req: ApprovalReq = { stage: firstStage(path), path, trail: [], byId: who.id, at: nowDt(), reason, ...extra };
      const label = which === "cancel" ? "cancel" : "split into instalments";
      if (req.stage === "approved") {
        patch(d.id, (x) => applyApproved(x, which, req));
      } else {
        patch(d.id, (x) => ({ ...x, [which === "cancel" ? "cancelReq" : "instalmentReq"]: req }));
        notify(targetFor(req.stage as never, who), `Approval needed: ${label} ${d.number} (${d.customer.name}) – ${STEP_LABEL[req.stage as keyof typeof STEP_LABEL]} step.`, `/crm/invoices/${d.id}`);
      }
    };
    const applyApproved = (x: BillDoc, which: "cancel" | "instalment", req: ApprovalReq): BillDoc => {
      if (which === "cancel") return { ...x, status: "cancelled", cancelReq: { ...req, stage: "approved" } };
      const total = totalsOf(x).total;
      const plan = planFor(x.items, total, x.date, s.settings.instalmentGapDays, addDays, true)
        .map((p, i) => ({ ...p, dueDate: req.dates?.[i] || p.dueDate }));
      return { ...x, instalments: plan, dueDate: plan[plan.length - 1].dueDate, instalmentReq: { ...req, stage: "approved" } };
    };

    return {
      settings: s.settings,
      sampleBanks: s.sampleBanks,
      docs: s.docs,
      vouchers: s.vouchers,
      notices: s.notices,
      get: find,
      bank: (id) => s.settings.banks.find((b) => b.id === id) ?? s.settings.banks.find((b) => b.primary) ?? s.settings.banks[0],
      saveSettings: (ns, by) => update((st) => {
        const banksChanged = JSON.stringify(ns.banks) !== JSON.stringify(st.settings.banks);
        return { ...st, settings: { ...ns, updatedAt: nowDt(), updatedBy: by }, sampleBanks: st.sampleBanks && !banksChanged };
      }),
      create: (d, by, dates) => {
        const id = `D${Date.now().toString(36)}`;
        if (d.kind === "invoice") {
          update((st) => makeInvoice(st, d, by, id, dates).st);
          return id;
        }
        update((st) => ({
          ...st,
          docs: [{ ...d, id, kind: "quotation", number: `QT-${yr(d.date)}-${pad(st.seq.QT)}`, createdAt: nowDt(), status: "draft", instalments: [], payments: [], createdById: by }, ...st.docs],
          seq: { ...st.seq, QT: st.seq.QT + 1 },
        }));
        return id;
      },
      updateQuote: (id, p) => patch(id, (x) => (x.kind === "quotation" && (x.status === "draft" || x.status === "sent") ? { ...x, ...p } : x)),
      setQuoteStatus: (id, status) => patch(id, (x) => (x.kind === "quotation" && x.status !== "converted" ? { ...x, status } : x)),
      convert: (quoteId, by) => {
        const q = find(quoteId);
        if (!q || q.kind !== "quotation" || q.status === "converted" || q.status === "declined") return null;
        const v = q.voucherCode ? s.vouchers.find((x) => x.code === q.voucherCode) : undefined;
        const voucherOk = !q.voucherCode || (v && voucherStatus(v, today) === "active");
        const draft: NewDoc = {
          kind: "invoice", date: today, dueDate: today, customer: q.customer, items: q.items, discountPercent: q.discountPercent,
          voucherCode: voucherOk ? q.voucherCode : undefined, voucherAmount: voucherOk ? q.voucherAmount : 0,
          taxPercent: q.taxPercent, bankId: q.bankId, notes: q.notes, createdById: q.createdById, ownerId: q.ownerId, linkedId: q.id,
        };
        const id = `D${Date.now().toString(36)}`;
        update((st) => {
          const number = `INV-${yr(today)}-${pad(st.seq.INV)}`;
          const t = totalsOf({ ...draft, payments: [] });
          const inv: BillDoc = {
            ...draft, id, number, createdAt: nowDt(), status: "unpaid", payments: [], createdById: by,
            instalments: planFor(draft.items, t.total, today, st.settings.instalmentGapDays, addDays),
          };
          inv.dueDate = inv.instalments[inv.instalments.length - 1].dueDate;
          return {
            ...st,
            docs: [inv, ...st.docs.map((d) => (d.id === quoteId ? { ...d, status: "converted" as const, linkedId: id } : d))],
            vouchers: useVoucher(st, draft.voucherCode, number),
            seq: { ...st.seq, INV: st.seq.INV + 1 },
          };
        });
        return id;
      },
      recordPayment: (id, p) => {
        const d = find(id);
        if (!d) return "";
        const receiptNo = `RCPT-${yr(p.date)}-${pad(s.seq.RCPT)}`;
        const pay: Payment = { ...p, id: `P${Date.now().toString(36)}`, receiptNo, at: nowDt() };
        update((st) => ({
          ...st,
          seq: { ...st.seq, RCPT: st.seq.RCPT + 1 },
          docs: st.docs.map((x) => {
            if (x.id !== id) return x;
            const nx = { ...x, payments: [...x.payments, pay] };
            return { ...nx, status: statusAfterPay(nx) };
          }),
        }));
        const msg = `Payment received: ${pkr(p.amount)} for ${d.number} (${d.customer.name}). Receipt ${receiptNo}.`;
        for (const to of new Set([d.ownerId, d.createdById])) if (to !== p.byId) notify(to, msg, `/crm/invoices/${d.id}`);
        return pay.id;
      },
      requestCancel: (id, who, reason, proof) => {
        const d = find(id);
        if (!d || d.kind !== "invoice" || d.status === "cancelled") return;
        startReq(d, "cancel", who, reason, { proof });
      },
      requestInstalments: (id, who, reason, dates) => {
        const d = find(id);
        if (!d || d.kind !== "invoice" || d.instalments.length > 1) return;
        startReq(d, "instalment", who, reason, { dates });
      },
      decide: (id, which, decision, byId, note) => {
        const d = find(id);
        const req = which === "cancel" ? d?.cancelReq : d?.instalmentReq;
        if (!d || !req || req.stage === "approved" || req.stage === "rejected") return;
        const step = req.stage;
        const trail = [...req.trail, { step, byId, at: nowDt(), decision, note }];
        const stage = decision === "rejected" ? "rejected" : nextStage(req.path, step);
        const nreq: ApprovalReq = { ...req, trail, stage };
        const label = which === "cancel" ? "Cancellation" : "Instalment plan";
        if (stage === "approved") patch(id, (x) => applyApproved(x, which, nreq));
        else patch(id, (x) => ({ ...x, [which === "cancel" ? "cancelReq" : "instalmentReq"]: nreq }));
        if (stage === "approved" || stage === "rejected") {
          notify(req.byId, `${label} for ${d.number} was ${stage}${note ? `: ${note}` : "."}`, `/crm/invoices/${id}`);
        } else {
          notify(targetFor(stage, { supervisorId: undefined }), `Approval needed: ${label.toLowerCase()} ${d.number} – ${STEP_LABEL[stage]} step.`, `/crm/invoices/${id}`);
        }
      },
      findVoucher: (code) => s.vouchers.find((v) => v.code.toUpperCase() === code.trim().toUpperCase()),
      createVoucher: (v) => {
        const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
        let code = "";
        do { code = "PV-" + Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join(""); }
        while (s.vouchers.some((x) => x.code === code));
        update((st) => ({ ...st, vouchers: [{ ...v, code, createdAt: nowDt(), status: "active" }, ...st.vouchers] }));
        return code;
      },
      cancelVoucher: (code) => update((st) => ({ ...st, vouchers: st.vouchers.map((v) => (v.code === code && v.status === "active" ? { ...v, status: "cancelled" as const } : v)) })),
      deleteVoucher: (code) => update((st) => ({ ...st, vouchers: st.vouchers.filter((v) => v.code !== code) })),
      postNotice: (n) => {
        const id = `N${s.seq.NT}`;
        update((st) => ({ ...st, notices: [{ ...n, id, at: nowDt() }, ...st.notices], seq: { ...st.seq, NT: st.seq.NT + 1 } }));
        office?.notify({ to: "all", text: `Notice: ${n.title}`, href: "/notices", kind: "notice" });
      },
      updateNotice: (id, p) => update((st) => ({ ...st, notices: st.notices.map((n) => (n.id === id ? { ...n, ...p } : n)) })),
      deleteNotice: (id) => update((st) => ({ ...st, notices: st.notices.filter((n) => n.id !== id) })),
      reset: () => {
        resetStoreState("billing", KEY, remoteMode).catch(() => {});
        setState(seed(new Date()));
      },
    };
  }, [state, remoteMode, update, office]);

  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}

export function useBilling() {
  return useContext(BillingContext);
}
