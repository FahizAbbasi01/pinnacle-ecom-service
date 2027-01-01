"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Lock, Plus, Ticket, Trash2, AlertTriangle } from "lucide-react";
import { useBilling } from "@/components/billing-store";
import { useCRM } from "@/components/crm-store";
import { useOffice } from "@/components/office-store";
import { useRole } from "@/components/role-context";
import { useBillingActor } from "@/components/billing/common";
import { formatPhone, PHONE_RE } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";
import { PAY_TERMS, planFor, termsOf, totalsOf, voucherStatus, type Customer, type LineItem } from "@/lib/billing-types";
import { addDays, fmtDate, ymd } from "@/lib/dates";
import { pkr } from "@/lib/format";

type Kind = "quotation" | "invoice";

export default function NewDocPage() {
  const b = useBilling();
  const crm = useCRM();
  const office = useOffice();
  const { now } = useRole();
  const a = useBillingActor();
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("quotation");
  const [editId, setEditId] = useState<string | null>(null);
  const [clientId, setClientId] = useState("");
  const [cust, setCust] = useState<Customer>({ name: "", phone: "", city: "", business: "", address: "" });
  const [date, setDate] = useState("");
  const [items, setItems] = useState<LineItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [voucherInput, setVoucherInput] = useState("");
  const [voucherCode, setVoucherCode] = useState<string | undefined>();
  const [voucherMsg, setVoucherMsg] = useState("");
  const [bankId, setBankId] = useState("");
  const [notes, setNotes] = useState("");
  const [dates, setDates] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Read ?kind= / ?edit= / ?client= once.
  useEffect(() => {
    if (!b || !now || loaded) return;
    const p = new URLSearchParams(window.location.search);
    const k = p.get("kind") === "invoice" ? "invoice" : "quotation";
    setKind(k);
    setDate(ymd(now));
    const e = p.get("edit");
    const d = e ? b.get(e) : undefined;
    if (d && d.kind === "quotation" && (d.status === "draft" || d.status === "sent")) {
      setEditId(d.id); setKind("quotation"); setClientId(d.customer.clientId ?? ""); setCust(d.customer); setDate(d.date);
      setItems(d.items); setDiscount(d.discountPercent); setVoucherCode(d.voucherCode); setVoucherInput(d.voucherCode ?? ""); setBankId(d.bankId); setNotes(d.notes);
    }
    const c = p.get("client");
    if (c && crm) {
      const cl = crm.clients.find((x) => x.id === c);
      if (cl) { setClientId(cl.id); setCust({ clientId: cl.id, name: cl.name, phone: cl.phone, city: cl.city, business: cl.businessName, address: cl.businessAddress || cl.address }); }
    }
    setLoaded(true);
  }, [b, crm, now, loaded]);

  const services = office?.services ?? [];
  const sub = items.reduce((s, i) => s + i.qty * i.rate, 0);
  const voucher = voucherCode && b ? b.findVoucher(voucherCode) : undefined;
  const afterDiscount = sub - Math.round((sub * discount) / 100);
  const voucherAmount = voucher ? (voucher.type === "percent" ? Math.round((afterDiscount * voucher.value) / 100) : Math.min(voucher.value, afterDiscount)) : 0;
  const tax = b?.settings.taxPercent ?? 0;
  const totals = totalsOf({ items, discountPercent: discount, voucherAmount, taxPercent: tax, payments: [] });
  const gap = b?.settings.instalmentGapDays ?? 30;
  const plan = useMemo(() => (date ? planFor(items, totals.total, date, gap, addDays) : []), [items, totals.total, date, gap]);
  useEffect(() => { setDates(plan.map((p) => p.dueDate)); }, [plan.length, date]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!b || !crm || !now || !loaded) return <Loading />;
  if (!a.canMake) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You can&apos;t make quotations or invoices.</div></Card>;

  const clients = crm.clients.filter((c) => !c.archived).sort((x, y) => x.name.localeCompare(y.name));
  const pickClient = (id: string) => {
    setClientId(id);
    const cl = clients.find((c) => c.id === id);
    setCust(cl ? { clientId: cl.id, name: cl.name, phone: cl.phone, city: cl.city, business: cl.businessName, address: cl.businessAddress || cl.address } : { name: "", phone: "", city: "", business: "", address: "" });
    setVoucherCode(undefined); setVoucherMsg("");
  };
  const addService = (sid: string) => {
    const sv = services.find((x) => x.id === sid);
    if (!sv) return;
    setItems([...items, { id: `i${Date.now().toString(36)}`, serviceId: sv.id, name: sv.name, description: sv.notes, qty: 1, rate: sv.price, unit: sv.unit, terms: termsOf(sv) }]);
    if (!items.length && !bankId) setBankId(sv.bankId ?? "");
  };
  const setItem = (i: number, p: Partial<LineItem>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const checkVoucher = () => {
    const v = b.findVoucher(voucherInput);
    const today = ymd(now);
    if (!voucherInput.trim()) { setVoucherCode(undefined); setVoucherMsg(""); return; }
    if (!v) { setVoucherCode(undefined); setVoucherMsg("No voucher with this code."); return; }
    const st = voucherStatus(v, today);
    if (st !== "active" && v.code !== voucherCode) { setVoucherCode(undefined); setVoucherMsg(st === "used" ? `Already used on ${v.usedOn}.` : st === "expired" ? `Expired on ${fmtDate(v.validUntil)}.` : "This voucher was cancelled."); return; }
    if (v.phone.replace(/\D/g, "") !== cust.phone.replace(/\D/g, "")) { setVoucherCode(undefined); setVoucherMsg(`This voucher belongs to another phone number (${v.phone}).`); return; }
    setVoucherCode(v.code);
    setVoucherMsg(`${v.type === "percent" ? `${v.value}% off` : `${pkr(v.value)} off`} – ${v.purpose}. Valid till ${fmtDate(v.validUntil)}.`);
  };

  const errs = {
    name: !cust.name.trim() ? "Customer name is required" : "",
    phone: !PHONE_RE.test(cust.phone) ? "Use format 0300-1234567" : "",
    items: !items.length ? "Add at least one service" : items.some((i) => !(i.qty > 0) || !(i.rate > 0) || !i.name.trim()) ? "Every line needs a name, quantity and rate" : "",
    discount: discount < 0 ? "Can't be negative" : discount > a.discountLimit ? `Your discount limit is ${a.discountLimit}%. Ask your supervisor or Admin for more.` : "",
    dates: kind === "invoice" && dates.some((d, i) => !d || (i > 0 && d < dates[i - 1])) ? "Each instalment date must be on or after the one before" : "",
  };
  const bad = Object.values(errs).some(Boolean);
  const bank = b.bank(bankId || undefined);

  const save = () => {
    setTried(true);
    if (bad) return;
    if (kind === "invoice" && !confirm) { setConfirm(true); return; }
    let customer = { ...cust, name: cust.name.trim(), phone: cust.phone, city: cust.city.trim() };
    if (!clientId) {
      const known = crm.clientByPhone(customer.phone); // same number = same client: reuse it
      const id = known?.id ?? crm.addClient({ name: customer.name, phone: customer.phone, whatsapp: customer.phone, cnic: "", city: customer.city, address: customer.address ?? "", businessName: customer.business ?? "", businessPhone: "", businessAddress: customer.address ?? "" });
      customer = { ...customer, clientId: id };
    }
    const body = {
      kind, date, customer, items, discountPercent: discount, voucherCode, voucherAmount, taxPercent: tax,
      bankId: bank?.id ?? "", notes: notes.trim(), createdById: a.me, ownerId: a.me,
      dueDate: kind === "quotation" ? addDays(date, b.settings.quotationValidDays) : dates[dates.length - 1] ?? date,
    };
    if (editId) { b.updateQuote(editId, body); router.push(`/crm/invoices/${editId}`); return; }
    const id = b.create(body, a.me, kind === "invoice" ? dates : undefined);
    router.push(`/crm/invoices/${id}`);
  };

  return (
    <>
      <Link href="/crm/invoices" className="mb-3 flex w-fit items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> Invoices & Quotations</Link>
      <PageHeader title={editId ? "Edit quotation" : kind === "invoice" ? "New invoice" : "New quotation"}
        subtitle={kind === "invoice" ? "Invoices can't be deleted once made. Send a quotation first if the client hasn't agreed yet." : "Send this to the client. When they agree, turn it into an invoice with one click."} />

      {!editId && (
        <div className="mb-4 inline-flex rounded-full bg-navy-50 p-1 text-[13px] font-semibold">
          {(["quotation", "invoice"] as Kind[]).map((k) => (
            <button key={k} onClick={() => setKind(k)} className={`rounded-full px-4 py-1.5 ${kind === k ? "bg-white text-navy-900 shadow-sm" : "text-navy-700/60"}`}>{k === "quotation" ? "Quotation" : "Invoice"}</button>
          ))}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card title="Customer">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Client" className="sm:col-span-2">
                <Select value={clientId} onChange={(e) => pickClient(e.target.value)}
                  options={[{ value: "", label: "➕ New customer (will be added to Client Profiles)" }, ...clients.map((c) => ({ value: c.id, label: `${c.name} – ${c.businessName} – ${c.phone}` }))]} />
              </Field>
              <Field label="Customer name *" error={tried ? errs.name : ""}><Input disabled={!!clientId} value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} /></Field>
              <Field label="Contact # *" error={tried ? errs.phone : ""}><Input disabled={!!clientId} inputMode="numeric" placeholder="0300-1234567" value={cust.phone} onChange={(e) => setCust({ ...cust, phone: formatPhone(e.target.value) })} /></Field>
              <Field label="Business name"><Input disabled={!!clientId} value={cust.business ?? ""} onChange={(e) => setCust({ ...cust, business: e.target.value })} /></Field>
              <Field label="City"><Input disabled={!!clientId} value={cust.city} onChange={(e) => setCust({ ...cust, city: e.target.value })} /></Field>
              <Field label="Address" className="sm:col-span-2"><Input disabled={!!clientId} value={cust.address ?? ""} onChange={(e) => setCust({ ...cust, address: e.target.value })} /></Field>
            </div>
          </Card>

          <Card title="Services">
            {items.length === 0 && <p className="mb-3 text-[13px] text-slate-500">Choose services from the rate list. Prices come from Service Charges.</p>}
            <ul className="space-y-3">
              {items.map((it, i) => (
                <li key={it.id} className="rounded-xl bg-navy-50/40 p-3 ring-1 ring-navy-100">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      {it.serviceId ? <div className="font-semibold text-navy-900">{it.name}</div>
                        : <Input value={it.name} placeholder="Service name" onChange={(e) => setItem(i, { name: e.target.value })} />}
                      <div className="mt-0.5 text-[11px] text-brand-700">{PAY_TERMS[it.terms].short} · {it.unit}</div>
                    </div>
                    <button className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Remove ${it.name}`} onClick={() => setItems(items.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
                  </div>
                  <Textarea rows={2} className="mt-2 !text-[12px]" value={it.description} placeholder="Description shown on the document" onChange={(e) => setItem(i, { description: e.target.value })} />
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <Field label="Qty"><Input type="number" min={1} value={it.qty || ""} onChange={(e) => setItem(i, { qty: Number(e.target.value) })} /></Field>
                    <Field label="Rate (Rs)" hint={!a.canPrice && it.serviceId ? "From rate list" : undefined}><Input type="number" min={0} disabled={!a.canPrice && !!it.serviceId} value={it.rate || ""} onChange={(e) => setItem(i, { rate: Number(e.target.value) })} /></Field>
                    <Field label="Amount"><div className="tabular flex h-10 items-center justify-end font-bold text-navy-900">{pkr(it.qty * it.rate)}</div></Field>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <Select value="" onChange={(e) => addService(e.target.value)} className="!w-auto flex-1"
                options={[{ value: "", label: "+ Add a service from the rate list…" }, ...services.map((s) => ({ value: s.id, label: `${s.name} – ${pkr(s.price)} ${s.unit}` }))]} />
              {a.canPrice && <Button variant="secondary" onClick={() => setItems([...items, { id: `i${Date.now().toString(36)}`, name: "", description: "", qty: 1, rate: 0, unit: "one-time", terms: "advance_100" }])}><Plus size={14} /> Custom line</Button>}
            </div>
            {tried && errs.items && <div className="mt-2 text-xs text-rose-600">{errs.items}</div>}
          </Card>

          {kind === "invoice" && items.length > 0 && (
            <Card title="Payment plan">
              <p className="mb-2 text-xs text-slate-500">{plan.length > 1 ? "Development services are paid in 3 instalments (20 / 50 / 30). Set the date for each." : "Paid 100% in advance, as per the terms."}</p>
              <ul className="divide-y divide-navy-50">
                {plan.map((p, i) => (
                  <li key={p.no} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
                    <span className="min-w-0 flex-1"><b>{plan.length > 1 ? `${p.no}. ` : ""}{p.label}</b> <span className="text-slate-500">({p.percent}%)</span></span>
                    <span className="tabular w-28 text-right font-semibold">{pkr(p.amount)}</span>
                    <Input type="date" className="!w-40" value={dates[i] ?? ""} onChange={(e) => setDates(dates.map((d, j) => (j === i ? e.target.value : d)))} />
                  </li>
                ))}
              </ul>
              {tried && errs.dates && <div className="mt-1 text-xs text-rose-600">{errs.dates}</div>}
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card title="Details">
            <div className="space-y-3">
              <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <Field label="Bank account on the document">
                <Select value={bank?.id ?? ""} onChange={(e) => setBankId(e.target.value)} options={b.settings.banks.map((x) => ({ value: x.id, label: `${x.bankName} – ${x.number}${x.primary ? " (primary)" : ""}` }))} />
              </Field>
              {!b.settings.banks.length && <div className="flex gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800"><AlertTriangle size={13} className="mt-0.5 shrink-0" />No bank account added yet. Super Admin adds it in Billing Settings.</div>}
              {b.sampleBanks && <div className="flex gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800"><AlertTriangle size={13} className="mt-0.5 shrink-0" />Bank details are still sample numbers. Super Admin should update them in Billing Settings.</div>}
              <Field label={`Discount % (your limit ${a.discountLimit}%)`} error={tried || discount > a.discountLimit ? errs.discount : ""}>
                <Input type="number" min={0} max={100} value={discount || ""} onChange={(e) => setDiscount(Number(e.target.value))} />
              </Field>
              <Field label="Discount voucher" error={voucherCode ? "" : voucherMsg} hint={voucherCode ? voucherMsg : "Code given to the customer, e.g. PV-7K3Q9"}>
                <div className="flex gap-2">
                  <Input value={voucherInput} placeholder="PV-XXXXX" onChange={(e) => setVoucherInput(e.target.value.toUpperCase())} />
                  <Button variant="secondary" onClick={checkVoucher}><Ticket size={14} /> Apply</Button>
                </div>
              </Field>
              <Field label="Note on the document"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            </div>
          </Card>

          <Card title="Total">
            <table className="w-full text-[13px]">
              <tbody>
                <tr><td className="py-0.5 text-slate-500">Subtotal</td><td className="tabular text-right">{pkr(totals.subtotal)}</td></tr>
                {totals.discount > 0 && <tr><td className="py-0.5 text-slate-500">Discount {discount}%</td><td className="tabular text-right">− {pkr(totals.discount)}</td></tr>}
                {totals.voucher > 0 && <tr><td className="py-0.5 text-slate-500">Voucher {voucherCode}</td><td className="tabular text-right">− {pkr(totals.voucher)}</td></tr>}
                {totals.tax > 0 && <tr><td className="py-0.5 text-slate-500">{b.settings.taxLabel} {tax}%</td><td className="tabular text-right">{pkr(totals.tax)}</td></tr>}
                <tr className="border-t border-navy-100"><td className="pt-1.5 text-base font-bold">Total</td><td className="tabular pt-1.5 text-right text-lg font-extrabold text-navy-900">{pkr(totals.total)}</td></tr>
              </tbody>
            </table>
            <Button className="mt-4 w-full" onClick={save}>{editId ? "Save changes" : kind === "invoice" ? "Create invoice" : "Save quotation"}</Button>
            {tried && bad && <p className="mt-2 text-center text-xs text-rose-600">Please fix the highlighted fields.</p>}
          </Card>
        </div>
      </div>

      {confirm && (
        <Modal title="Create this invoice?" onClose={() => setConfirm(false)} footer={<>
          <Button variant="secondary" onClick={() => setConfirm(false)}>Go back</Button>
          <Button onClick={save}>Yes, create invoice</Button>
        </>}>
          <div className="space-y-2 text-[13px] text-slate-700">
            <p><b>{pkr(totals.total)}</b> for <b>{cust.name}</b>.</p>
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Once made, an invoice <b>can&apos;t be deleted</b>. The amount is added to recoveries under <b>your name</b> until it is paid. To cancel it later you will need a reason, proof and approval.</p>
            {voucherCode && <p>Voucher <b>{voucherCode}</b> will be marked as used.</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
