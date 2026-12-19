"use client";

import { useState } from "react";
import { AlertTriangle, Lock, Plus, Save, Star, Trash2 } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useBilling } from "@/components/billing-store";
import { useActor } from "@/components/crm/common";
import { Button, Field, Input, Loading, Select, Tabs, Textarea } from "@/components/forms";
import { Badge, Card, PageHeader } from "@/components/ui";
import { CHAINS, type Chain } from "@/lib/office-types";
import type { BankAccount, BillingSettings } from "@/lib/billing-types";
import { fmtDt } from "@/lib/dates";

type Tab = "company" | "banks" | "rules" | "terms";
const IBAN_RE = /^PK\d{2}[A-Z]{4}\d{16}$/;

function validate(s: BillingSettings): Record<string, string> {
  const e: Record<string, string> = {};
  if (!s.company.name.trim()) e.name = "Company name is required";
  if (s.company.email && !/^\S+@\S+\.\S+$/.test(s.company.email)) e.email = "Enter a valid email";
  if (!s.banks.length) e.banks = "Add at least one bank account";
  s.banks.forEach((b, i) => {
    if (!b.bankName.trim() || !b.title.trim() || !b.number.trim()) e[`bank${i}`] = "Bank name, account title and account number are required";
    else if (b.iban && !IBAN_RE.test(b.iban.replace(/\s/g, "").toUpperCase())) e[`bank${i}`] = "IBAN should look like PK36SCBL0000001123456702 (24 characters)";
  });
  if (s.banks.length && s.banks.filter((b) => b.primary).length !== 1) e.banks = "Choose one primary account";
  if (s.taxPercent < 0 || s.taxPercent > 50) e.tax = "0 – 50%";
  for (const k of ["staff", "supervisor", "admin"] as const) if (s.discount[k] < 0 || s.discount[k] > 100) e[`disc_${k}`] = "0 – 100%";
  if (s.voucherValidityDays < 1 || s.voucherValidityDays > 365) e.validity = "1 – 365 days";
  if (s.instalmentGapDays < 1 || s.instalmentGapDays > 120) e.gap = "1 – 120 days";
  if (s.quotationValidDays < 1 || s.quotationValidDays > 90) e.qvalid = "1 – 90 days";
  if (!s.terms.trim()) e.terms = "Terms & Conditions can't be empty";
  return e;
}

export default function BillingSettingsPage() {
  const b = useBilling();
  const r = useRole();
  const { nameOf } = useActor();
  const [tab, setTab] = useState<Tab>("company");
  const [draft, setDraft] = useState<BillingSettings | null>(null);
  const [tried, setTried] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!b || !r.ready) return <Loading />;
  if (!r.can("settings/billing")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />Only the Super Admin can open Billing Settings.</div></Card>;
  const canEdit = r.can("settings/billing", 3);
  const s = draft ?? b.settings;
  const set = (p: Partial<BillingSettings>) => { setSaved(false); setDraft({ ...s, ...p }); };
  const setCo = (p: Partial<BillingSettings["company"]>) => set({ company: { ...s.company, ...p } });
  const setBank = (i: number, p: Partial<BankAccount>) => set({ banks: s.banks.map((x, j) => (j === i ? { ...x, ...p } : p.primary ? { ...x, primary: false } : x)) });
  const errs = validate(s);
  const bad = Object.keys(errs).length > 0;
  const save = () => {
    setTried(true);
    if (bad || !draft) return;
    b.saveSettings({ ...draft, banks: draft.banks.map((x) => ({ ...x, iban: x.iban.replace(/\s/g, "").toUpperCase() })) }, r.me ?? "");
    setDraft(null); setTried(false); setSaved(true);
  };
  const E = (k: string) => (tried ? errs[k] : "");
  const dis = !canEdit;

  return (
    <>
      <PageHeader title="Billing Settings" subtitle={`Used on every quotation, invoice and receipt · Last saved ${fmtDt(b.settings.updatedAt)} by ${nameOf(b.settings.updatedBy)}`} />

      {!b.settings.banks.length && !draft && (
        <div className="mb-4 flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-[13px] text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>No bank account yet. Open <b>Bank accounts</b> and add your real account before making an invoice.</span>
        </div>
      )}

      {b.sampleBanks && !draft && (
        <div className="mb-4 flex items-start gap-2 rounded-2xl bg-amber-50 px-4 py-3 text-[13px] text-amber-900 ring-1 ring-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>The bank accounts are <b>sample numbers</b>. Enter your real accounts in <b>Bank accounts</b> before sending any invoice to a client.</span>
        </div>
      )}

      {(draft || saved) && (
        <div className={`sticky top-16 z-20 mb-4 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-[13px] shadow-sm ring-1 print:hidden ${saved ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-amber-50 text-amber-900 ring-amber-200"}`}>
          <span className="flex-1">{saved ? "Saved. New quotations and invoices use these settings." : tried && bad ? <b>Please fix the highlighted fields.</b> : <b>You have unsaved changes.</b>}</span>
          {draft && <>
            <Button size="sm" variant="secondary" onClick={() => { setDraft(null); setTried(false); }}>Undo</Button>
            <Button size="sm" onClick={save}><Save size={14} /> Save</Button>
          </>}
        </div>
      )}

      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { id: "company", label: "Company details" },
        { id: "banks", label: "Bank accounts", count: s.banks.length },
        { id: "rules", label: "Tax, discounts & approvals" },
        { id: "terms", label: "Terms & Conditions" },
      ]} />

      {tab === "company" && (
        <Card title="Shown at the top of quotations, invoices and receipts">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Company name *" error={E("name")}><Input disabled={dis} value={s.company.name} onChange={(e) => setCo({ name: e.target.value })} /></Field>
            <Field label="Tagline"><Input disabled={dis} value={s.company.tagline} onChange={(e) => setCo({ tagline: e.target.value })} /></Field>
            <Field label="Address" className="sm:col-span-2"><Input disabled={dis} value={s.company.address} onChange={(e) => setCo({ address: e.target.value })} /></Field>
            <Field label="Phone"><Input disabled={dis} value={s.company.phone} placeholder="042-35xxxxxx" onChange={(e) => setCo({ phone: e.target.value })} /></Field>
            <Field label="Email" error={E("email")}><Input disabled={dis} value={s.company.email} placeholder="info@yourcompany.com" onChange={(e) => setCo({ email: e.target.value })} /></Field>
            <Field label="Website"><Input disabled={dis} value={s.company.website} onChange={(e) => setCo({ website: e.target.value })} /></Field>
            <Field label="NTN"><Input disabled={dis} value={s.company.ntn} onChange={(e) => setCo({ ntn: e.target.value })} /></Field>
          </div>
        </Card>
      )}

      {tab === "banks" && (
        <Card title="Bank accounts" action={canEdit ? { label: "Add account", onClick: () => set({ banks: [...s.banks, { id: `B${Date.now().toString(36)}`, bankName: "", title: s.company.name, number: "", iban: "", primary: !s.banks.length }] }) } : undefined}>
          <p className="mb-3 text-xs text-slate-500">The primary account is used by default. A service can use a different account (set it in Service Charges), and the person making the invoice can change it.</p>
          {errs.banks && tried && <div className="mb-2 text-xs text-rose-600">{errs.banks}</div>}
          <ul className="space-y-3">
            {s.banks.map((x, i) => (
              <li key={x.id} className={`rounded-xl p-3 ring-1 ${x.primary ? "bg-brand-50/50 ring-brand-200" : "ring-navy-100"}`}>
                <div className="mb-2 flex items-center gap-2">
                  {x.primary ? <Badge color="brand"><Star size={11} className="mr-0.5 inline" /> Primary</Badge>
                    : canEdit && <button className="text-xs font-semibold text-brand-600" onClick={() => setBank(i, { primary: true })}>Make primary</button>}
                  {canEdit && s.banks.length > 1 && (
                    <button className="ml-auto grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove account"
                      onClick={() => set({ banks: s.banks.filter((_, j) => j !== i).map((y, j, arr) => (x.primary && j === 0 && !arr.some((z) => z.primary) ? { ...y, primary: true } : y)) })}><Trash2 size={15} /></button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Field label="Bank name"><Input disabled={dis} value={x.bankName} onChange={(e) => setBank(i, { bankName: e.target.value })} /></Field>
                  <Field label="Account title"><Input disabled={dis} value={x.title} onChange={(e) => setBank(i, { title: e.target.value })} /></Field>
                  <Field label="Account number"><Input disabled={dis} value={x.number} onChange={(e) => setBank(i, { number: e.target.value })} /></Field>
                  <Field label="IBAN"><Input disabled={dis} value={x.iban} placeholder="PK36SCBL0000001123456702" onChange={(e) => setBank(i, { iban: e.target.value })} /></Field>
                </div>
                {E(`bank${i}`) && <div className="mt-1 text-xs text-rose-600">{E(`bank${i}`)}</div>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === "rules" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Tax">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Tax name"><Input disabled={dis} value={s.taxLabel} onChange={(e) => set({ taxLabel: e.target.value })} /></Field>
              <Field label="Tax %" error={E("tax")} hint="0 = no tax line on invoices"><Input disabled={dis} type="number" min={0} max={50} value={s.taxPercent} onChange={(e) => set({ taxPercent: Number(e.target.value) })} /></Field>
            </div>
          </Card>
          <Card title="Maximum discount allowed">
            <p className="mb-3 text-xs text-slate-500">Applies to the discount on a quotation/invoice and to vouchers. Super Admin has no limit. Only the Super Admin can change these.</p>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Employees %" error={E("disc_staff")}><Input disabled={dis} type="number" min={0} max={100} value={s.discount.staff} onChange={(e) => set({ discount: { ...s.discount, staff: Number(e.target.value) } })} /></Field>
              <Field label="Supervisors %" error={E("disc_supervisor")}><Input disabled={dis} type="number" min={0} max={100} value={s.discount.supervisor} onChange={(e) => set({ discount: { ...s.discount, supervisor: Number(e.target.value) } })} /></Field>
              <Field label="Admin %" error={E("disc_admin")}><Input disabled={dis} type="number" min={0} max={100} value={s.discount.admin} onChange={(e) => set({ discount: { ...s.discount, admin: Number(e.target.value) } })} /></Field>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Field label="Voucher valid for (days)" error={E("validity")}><Input disabled={dis} type="number" min={1} value={s.voucherValidityDays} onChange={(e) => set({ voucherValidityDays: Number(e.target.value) })} /></Field>
              <Field label="Vouchers per employee"><Input disabled value="Unlimited · one-time use each" /></Field>
            </div>
          </Card>
          <Card title="Approvals">
            <div className="space-y-3">
              <Field label="Cancelling an invoice" hint="Invoices are never deleted. The person who made it asks for cancellation with a reason and proof.">
                <Select disabled={dis} value={s.cancelChain} onChange={(e) => set({ cancelChain: e.target.value as Chain })} options={CHAINS} />
              </Field>
              <Field label="Splitting an invoice into instalments" hint="Development services get 20 / 50 / 30 automatically – this is for other invoices.">
                <Select disabled={dis} value={s.instalmentChain} onChange={(e) => set({ instalmentChain: e.target.value as Chain })} options={CHAINS} />
              </Field>
            </div>
          </Card>
          <Card title="Dates">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Days between instalments" error={E("gap")} hint="Sales can change each date"><Input disabled={dis} type="number" min={1} value={s.instalmentGapDays} onChange={(e) => set({ instalmentGapDays: Number(e.target.value) })} /></Field>
              <Field label="Quotation valid for (days)" error={E("qvalid")}><Input disabled={dis} type="number" min={1} value={s.quotationValidDays} onChange={(e) => set({ quotationValidDays: Number(e.target.value) })} /></Field>
            </div>
          </Card>
        </div>
      )}

      {tab === "terms" && (
        <Card title="Terms & Conditions" >
          <p className="mb-2 text-xs text-slate-500">Printed on the second page of every quotation and invoice. Start a heading with a number (1. …) and points with “- ”.</p>
          <Textarea disabled={dis} rows={22} value={s.terms} onChange={(e) => set({ terms: e.target.value })} className="font-mono !text-[12px]" />
          {E("terms") && <div className="mt-1 text-xs text-rose-600">{E("terms")}</div>}
        </Card>
      )}
    </>
  );
}
