"use client";

import { useEffect, useState } from "react";
import { BadgePercent, CheckCircle2, Copy, Lock, MessageCircle, Plus, Search, Trash2, XCircle } from "lucide-react";
import { useBilling } from "@/components/billing-store";
import { useCRM } from "@/components/crm-store";
import { useBillingActor } from "@/components/billing/common";
import { Pills, SearchInput, formatPhone, PHONE_RE, waLink } from "@/components/crm/common";
import { useQueryAction } from "@/components/quick-actions";
import { Button, Field, Input, Loading, Modal, Select } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { useRole } from "@/components/role-context";
import { voucherStatus, type Voucher, type VoucherStatus } from "@/lib/billing-types";
import { addDays, fmtDate, ymd } from "@/lib/dates";
import { pkr } from "@/lib/format";

const ST: Record<VoucherStatus, [Parameters<typeof Badge>[0]["color"], string]> = {
  active: ["green", "Active"], used: ["blue", "Used"], expired: ["gray", "Expired"], cancelled: ["red", "Cancelled"],
};

type Draft = { clientId: string; customerName: string; phone: string; type: "percent" | "value"; value: number; purpose: string; validUntil: string };

export default function VouchersPage() {
  const b = useBilling();
  const crm = useCRM();
  const { now, role } = useRole();
  const isSA = role === "superadmin";
  const [del, setDel] = useState<Voucher | null>(null);
  const a = useBillingActor();
  const [view, setView] = useState<VoucherStatus | "all">("active");
  const [q, setQ] = useState("");
  const [d, setD] = useState<Draft | null>(null);
  const [tried, setTried] = useState(false);
  const [made, setMade] = useState<Voucher | null>(null);
  const [check, setCheck] = useState<{ phone: string; searched?: boolean } | null>(null);
  const today = now ? ymd(now) : "";
  const open = () => { if (!b) return; setTried(false); setD({ clientId: "", customerName: "", phone: "", type: "percent", value: Math.min(10, a.discountLimit), purpose: "", validUntil: addDays(today, b.settings.voucherValidityDays) }); };
  const [wantNew, setWantNew] = useState(false);
  useQueryAction("new", () => setWantNew(true));
  useEffect(() => { if (wantNew && b && now) { setWantNew(false); open(); } }, [wantNew, b, now]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!b || !crm || !now) return <Loading />;
  if (!a.can("crm/vouchers")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to Discount Vouchers.</div></Card>;

  const canMake = a.can("crm/vouchers", 2);
  const canValue = a.can("crm/vouchers", 3);
  const mine = b.vouchers.filter((v) => a.inScope("crm/vouchers", [v.createdById]));
  const s = q.trim().toLowerCase();
  const sDigits = s.replace(/\D/g, "");
  const rows = mine.filter((v) => (view === "all" || voucherStatus(v, today) === view) && (!s || [v.code, v.customerName, v.phone, v.purpose].some((x) => x.toLowerCase().includes(s)) || (sDigits.length >= 4 && v.phone.replace(/\D/g, "").includes(sDigits))));
  const count = (st: VoucherStatus) => mine.filter((v) => voucherStatus(v, today) === st).length;
  const clients = crm.clients.filter((c) => !c.archived).sort((x, y) => x.name.localeCompare(y.name));

  const errs = d ? {
    name: !d.customerName.trim() ? "Customer name is required" : "",
    phone: !PHONE_RE.test(d.phone) ? "Use format 0300-1234567" : "",
    value: !(d.value > 0) ? "Enter the discount" : d.type === "percent" && d.value > a.discountLimit ? `Your limit is ${a.discountLimit}%` : "",
    purpose: !d.purpose.trim() ? "Write the purpose (e.g. Eid offer, referral)" : "",
    validUntil: !d.validUntil || d.validUntil < today ? "Choose a date from today onwards" : "",
  } : {};
  const save = () => {
    setTried(true);
    if (!d || Object.values(errs).some(Boolean)) return;
    const code = b.createVoucher({ customerName: d.customerName.trim(), phone: d.phone, type: d.type, value: d.value, purpose: d.purpose.trim(), validUntil: d.validUntil, createdById: a.me });
    setMade({ code, customerName: d.customerName.trim(), phone: d.phone, type: d.type, value: d.value, purpose: d.purpose.trim(), validUntil: d.validUntil, createdById: a.me, createdAt: "", status: "active" });
    setD(null);
  };
  const msg = (v: Voucher) => `Assalam o Alaikum ${v.customerName}, your Pinnacle Ecom discount voucher is ${v.code} for ${v.type === "percent" ? `${v.value}%` : pkr(v.value)} off. Valid till ${fmtDate(v.validUntil)}. It can be used once, with this phone number only.`;

  return (
    <>
      <PageHeader title="Discount Vouchers" subtitle="One-time vouchers linked to the customer's phone number"
        right={<div className="flex gap-2">
          <Button variant="secondary" onClick={() => setCheck({ phone: "" })}><Search size={15} /> Find by phone number</Button>
          {canMake && <Button onClick={open}><Plus size={15} /> New voucher</Button>}
        </div>} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active" value={String(count("active"))} icon={BadgePercent} color="pink" />
        <Stat label="Used" value={String(count("used"))} icon={CheckCircle2} tone="good" />
        <Stat label="Expired" value={String(count("expired"))} icon={XCircle} color="slate" />
        <Stat label="Your limit" value={`${a.discountLimit}%`} icon={BadgePercent} color="indigo" hint="Set by Super Admin" />
      </div>

      <div className="mb-3"><Pills<VoucherStatus | "all"> value={view} onChange={setView} items={[
        { id: "active", label: "Active", count: count("active") },
        { id: "used", label: "Used", count: count("used") },
        { id: "expired", label: "Expired", count: count("expired") },
        { id: "cancelled", label: "Cancelled", count: count("cancelled") },
        { id: "all", label: "All", count: mine.length },
      ]} /></div>

      <Card bodyClass="p-0">
        <div className="border-b border-navy-50 p-3 print:hidden"><SearchInput value={q} onChange={setQ} placeholder="Search code, customer, phone" /></div>
        {rows.length === 0 ? <Empty>No vouchers here</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((v) => {
              const st = voucherStatus(v, today);
              return (
                <li key={v.code} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <span className="tabular rounded-lg border-2 border-dashed border-pink-300 bg-pink-50 px-2.5 py-1 text-sm font-extrabold tracking-wider text-pink-700">{v.code}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-navy-900">{v.customerName}</span>
                      <Badge color={ST[st][0]}>{ST[st][1]}</Badge>
                    </div>
                    <div className="text-xs text-slate-500">{v.phone} · {v.purpose} · {st === "used" ? `used on ${v.usedOn}` : `valid till ${fmtDate(v.validUntil)}`} · by {a.nameOf(v.createdById)}</div>
                  </div>
                  <div className="tabular text-base font-extrabold text-navy-900">{v.type === "percent" ? `${v.value}%` : pkr(v.value)}</div>
                  {st === "active" && (
                    <div className="flex gap-1 print:hidden">
                      <a href={`${waLink(v.phone)}?text=${encodeURIComponent(msg(v))}`} target="_blank" rel="noreferrer" className="grid h-9 w-9 place-items-center rounded-full text-emerald-600 hover:bg-emerald-50" aria-label="Send on WhatsApp"><MessageCircle size={16} /></a>
                      {a.can("crm/vouchers", 3) && <button className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Cancel ${v.code}`} onClick={() => b.cancelVoucher(v.code)}><XCircle size={16} /></button>}
                      {isSA && <button className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Delete ${v.code}`} onClick={() => setDel(v)}><Trash2 size={16} /></button>}
                    </div>
                  )}
                  {st !== "active" && isSA && (
                    <div className="flex gap-1 print:hidden">
                      <button className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Delete ${v.code}`} onClick={() => setDel(v)}><Trash2 size={16} /></button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {d && (
        <Modal title="New discount voucher" onClose={() => setD(null)} footer={<>
          <Button variant="secondary" onClick={() => setD(null)}>Cancel</Button>
          <Button onClick={save}>Create voucher</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Client" className="sm:col-span-2">
              <Select value={d.clientId} onChange={(e) => { const c = clients.find((x) => x.id === e.target.value); setD({ ...d, clientId: e.target.value, customerName: c?.name ?? "", phone: c?.phone ?? "" }); }}
                options={[{ value: "", label: "New / other customer" }, ...clients.map((c) => ({ value: c.id, label: `${c.name} – ${c.phone}` }))]} />
            </Field>
            <Field label="Customer name *" error={tried ? errs.name : ""}><Input disabled={!!d.clientId} value={d.customerName} onChange={(e) => setD({ ...d, customerName: e.target.value })} /></Field>
            <Field label="Contact # *" error={tried ? errs.phone : ""} hint="The voucher works only with this number"><Input disabled={!!d.clientId} inputMode="numeric" value={d.phone} placeholder="0300-1234567" onChange={(e) => setD({ ...d, phone: formatPhone(e.target.value) })} /></Field>
            <Field label="Discount type">
              <Select value={d.type} onChange={(e) => setD({ ...d, type: e.target.value as Draft["type"] })} options={[{ value: "percent", label: "Percentage %" }, ...(canValue ? [{ value: "value", label: "Fixed amount (Rs)" }] : [])]} />
            </Field>
            <Field label={d.type === "percent" ? `Discount % (limit ${a.discountLimit}%)` : "Discount (Rs)"} error={tried || (d.type === "percent" && d.value > a.discountLimit) ? errs.value : ""}>
              <Input type="number" min={1} value={d.value || ""} onChange={(e) => setD({ ...d, value: Number(e.target.value) })} />
            </Field>
            <Field label="Purpose *" error={tried ? errs.purpose : ""}><Input value={d.purpose} placeholder="Eid offer / referral / returning client" onChange={(e) => setD({ ...d, purpose: e.target.value })} /></Field>
            <Field label="Valid until *" error={tried ? errs.validUntil : ""}><Input type="date" min={today} value={d.validUntil} onChange={(e) => setD({ ...d, validUntil: e.target.value })} /></Field>
          </div>
          <p className="mt-3 text-xs text-slate-500">Each voucher gets its own code and can be used only once – even if the invoice is not paid.</p>
        </Modal>
      )}

      {del && (
        <Modal title="Delete this voucher?" onClose={() => setDel(null)} footer={<>
          <Button variant="secondary" onClick={() => setDel(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => { b.deleteVoucher(del.code); setDel(null); }}>Delete voucher</Button>
        </>}>
          <p className="text-[13px] text-slate-600">Voucher <b className="tabular">{del.code}</b> for {del.customerName} ({del.phone}) will be removed from the active list. It is kept in the audit history (Settings → Activity &amp; Audit) with your name and the date, for Super Admin reference. This can&apos;t be undone here.</p>
        </Modal>
      )}

      {made && (
        <Modal title="Voucher created" onClose={() => setMade(null)} footer={<>
          <a href={`${waLink(made.phone)}?text=${encodeURIComponent(msg(made))}`} target="_blank" rel="noreferrer"><Button variant="secondary"><MessageCircle size={14} /> Send on WhatsApp</Button></a>
          <Button onClick={() => setMade(null)}>Done</Button>
        </>}>
          <div className="text-center">
            <div className="tabular mx-auto inline-block rounded-xl border-2 border-dashed border-pink-300 bg-pink-50 px-5 py-3 text-2xl font-extrabold tracking-widest text-pink-700">{made.code}</div>
            <p className="mt-3 text-[13px] text-slate-600">{made.type === "percent" ? `${made.value}%` : pkr(made.value)} off for {made.customerName} ({made.phone}), valid till {fmtDate(made.validUntil)}.</p>
            <button className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-600" onClick={() => navigator.clipboard?.writeText(made.code)}><Copy size={12} /> Copy code</button>
          </div>
        </Modal>
      )}

      {check && (() => {
        const digits = check.phone.replace(/\D/g, "");
        const matches = digits.length >= 4
          ? b.vouchers.filter((v) => { const d2 = v.phone.replace(/\D/g, ""); return d2 === digits || (digits.length >= 7 && (d2.endsWith(digits) || digits.endsWith(d2))); })
              .sort((x, y) => (y.createdAt || "").localeCompare(x.createdAt || ""))
          : [];
        return (
        <Modal title="Find vouchers by phone number" onClose={() => setCheck(null)} footer={<>
          <Button variant="secondary" onClick={() => setCheck(null)}>Close</Button>
          <Button onClick={() => setCheck({ phone: check.phone, searched: true })}>Search</Button>
        </>}>
          <Field label="Customer contact number" hint="Any format – e.g. 0300-1234567 or 03001234567">
            <Input inputMode="numeric" value={check.phone} placeholder="0300-1234567" onChange={(e) => setCheck({ phone: formatPhone(e.target.value) })} />
          </Field>
          {check.searched && (
            digits.length < 4 ? <p className="mt-3 text-[13px] text-slate-500">Enter a contact number to search.</p>
            : matches.length === 0 ? <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[13px] font-semibold text-rose-700">No vouchers found for this number.</p>
            : <div className="mt-3">
                <p className="mb-2 text-xs font-semibold text-navy-700/70">{matches.length} voucher{matches.length > 1 ? "s" : ""} for {formatPhone(check.phone)}</p>
                <ul className="divide-y divide-navy-50 rounded-xl ring-1 ring-navy-50">
                  {matches.map((v) => {
                    const st = voucherStatus(v, today);
                    return (
                      <li key={v.code} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                        <span className="tabular rounded-md border border-dashed border-pink-300 bg-pink-50 px-2 py-0.5 text-xs font-extrabold tracking-wider text-pink-700">{v.code}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5"><span className="text-[13px] font-semibold text-navy-900">{v.customerName}</span><Badge color={ST[st][0]}>{ST[st][1]}</Badge></div>
                          <div className="text-xs text-slate-500">{v.purpose} · {st === "used" ? `used on ${v.usedOn}` : `valid till ${fmtDate(v.validUntil)}`}</div>
                        </div>
                        <div className="tabular text-sm font-extrabold text-navy-900">{v.type === "percent" ? `${v.value}%` : pkr(v.value)}</div>
                      </li>
                    );
                  })}
                </ul>
              </div>
          )}
        </Modal>
        );
      })()}
    </>
  );
}
