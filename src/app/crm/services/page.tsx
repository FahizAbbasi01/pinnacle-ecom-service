"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2, Lock } from "lucide-react";
import { useOffice } from "@/components/office-store";
import { useHR } from "@/components/hr-store";
import { useBilling } from "@/components/billing-store";
import { PAY_TERMS, termsOf, type PayTerms } from "@/lib/billing-types";
import { useActor, SearchInput } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import type { Service } from "@/lib/office-types";
import { pkr } from "@/lib/format";
import { fmtDt } from "@/lib/dates";

const UNITS = ["one-time", "per month", "per listing", "per product", "per hour", "per year"];
type Draft = Omit<Service, "updatedAt" | "updatedBy">;

export default function ServicesPage() {
  const office = useOffice();
  const hr = useHR();
  const billing = useBilling();
  const { can, nameOf, isSA } = useActor();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [edit, setEdit] = useState<Draft | null>(null);
  const [tried, setTried] = useState(false);
  const [del, setDel] = useState<Service | null>(null);

  if (!office || !hr) return <Loading />;
  if (!can("crm/services")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to Service Charges.</div></Card>;

  const canEdit = can("crm/services", 2);
  const cats = Array.from(new Set(office.services.map((s) => s.category))).sort();
  const s = q.trim().toLowerCase();
  const rows = office.services.filter((x) => (!cat || x.category === cat) && (!s || [x.name, x.category, x.notes].some((v) => v.toLowerCase().includes(s))));
  const grouped = cats.filter((c) => rows.some((x) => x.category === c)).map((c) => ({ c, items: rows.filter((x) => x.category === c) }));
  const errs = edit ? {
    name: !edit.name.trim() ? "Service name is required" : office.services.some((x) => x.id !== edit.id && x.name.trim().toLowerCase() === edit.name.trim().toLowerCase()) ? "This service already exists" : "",
    category: !edit.category.trim() ? "Category is required" : "",
    price: !(edit.price > 0) ? "Enter a price above 0" : "",
  } : { name: "", category: "", price: "" };
  const history = office.log.filter((l) => l.area === "Service Charges").slice(0, 8);

  return (
    <>
      <PageHeader
        title="Service Charges"
        subtitle={canEdit ? "The approved rate list used for quotations and invoices" : "Approved rates – view only"}
        right={canEdit && <Button onClick={() => { setTried(false); setEdit({ id: `S${Date.now().toString(36)}`, name: "", category: cats[0] ?? "", price: 0, unit: "one-time", notes: "" }); }}><Plus size={15} /> Add service</Button>}
      />

      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
          <SearchInput value={q} onChange={setQ} placeholder="Search service or category" />
          <Select value={cat} onChange={(e) => setCat(e.target.value)} options={[{ value: "", label: "All categories" }, ...cats]} className="!w-auto flex-1 sm:!w-48 sm:flex-none" />
        </div>
        {grouped.length === 0 ? <Empty>No services found</Empty> : grouped.map(({ c, items }) => (
          <div key={c}>
            <div className="bg-navy-50/70 px-4 py-2 text-xs font-bold uppercase tracking-wider text-navy-700/70 sm:px-5">{c}</div>
            <ul className="divide-y divide-navy-50">
              {items.map((x) => (
                <li key={x.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-navy-900">{x.name}</div>
                    {x.notes && <div className="whitespace-pre-line text-xs text-slate-500">{x.notes}</div>}
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge color="navy">{PAY_TERMS[termsOf(x)].short}</Badge>
                      {x.bankId && billing?.bank(x.bankId) && <Badge color="gray">{billing.bank(x.bankId)!.bankName}</Badge>}
                    </div>
                    <div className="text-[11px] text-slate-400 print:hidden">Updated {fmtDt(x.updatedAt, hr.today)} by {nameOf(x.updatedBy)}</div>
                  </div>
                  <div className="text-right">
                    <div className="tabular text-base font-bold text-navy-900">{pkr(x.price)}</div>
                    <Badge color="brand">{x.unit}</Badge>
                  </div>
                  {canEdit && (
                    <div className="flex gap-1 print:hidden">
                      <button className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-navy-50 hover:text-brand-600" aria-label={`Edit ${x.name}`} onClick={() => { setTried(false); setEdit({ ...x }); }}><Pencil size={15} /></button>
                      {isSA && <button className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`Remove ${x.name}`} onClick={() => setDel(x)}><Trash2 size={15} /></button>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Card>

      {canEdit && history.length > 0 && (
        <Card title="Recent rate changes" className="mt-4 print:hidden">
          <ul className="divide-y divide-navy-50">
            {history.map((l, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-2 text-[13px]">
                <span className="text-navy-900">{l.text}</span>
                <span className="text-xs text-slate-500">{nameOf(l.byId)} · {fmtDt(l.at, hr.today)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {edit && (
        <Modal title={office.services.some((x) => x.id === edit.id) ? "Edit service" : "Add service"} onClose={() => setEdit(null)} footer={<>
          <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
          <Button onClick={() => { setTried(true); if (errs.name || errs.category || errs.price) return; office.saveService({ ...edit, name: edit.name.trim(), category: edit.category.trim(), notes: edit.notes.trim() }); setEdit(null); }}>Save</Button>
        </>}>
          <div className="space-y-3">
            <Field label="Service name *" error={tried ? errs.name : ""}><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Category *" error={tried ? errs.category : ""}>
              <Input list="svc-cats" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} />
              <datalist id="svc-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Price (Rs) *" error={tried ? errs.price : ""}><Input type="number" min={0} step={500} value={edit.price || ""} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value) })} /></Field>
              <Field label="Unit"><Select value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} options={UNITS} /></Field>
            </div>
            <Field label="Description – what is included and how it is delivered" hint="Your team reads this when explaining the service to a customer. It also appears on quotations.">
              <Textarea rows={4} value={edit.notes} placeholder="e.g. Store creation, logo & banner, 20 product listings, delivered in 7 working days." onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Payment terms" hint="From your Terms & Conditions">
                <Select value={termsOf(edit)} onChange={(e) => setEdit({ ...edit, payTerms: e.target.value as PayTerms })}
                  options={(Object.keys(PAY_TERMS) as PayTerms[]).map((k) => ({ value: k, label: PAY_TERMS[k].short }))} />
              </Field>
              <Field label="Bank account on invoice">
                <Select value={edit.bankId ?? ""} onChange={(e) => setEdit({ ...edit, bankId: e.target.value || undefined })}
                  options={[{ value: "", label: "Primary account" }, ...(billing?.settings.banks ?? []).map((b) => ({ value: b.id, label: `${b.bankName} – ${b.number}` }))]} />
              </Field>
            </div>
            <p className="text-xs text-slate-500">{PAY_TERMS[termsOf(edit)].label}</p>
            <p className="text-xs text-slate-500">Every price change is recorded with the old and new price.</p>
          </div>
        </Modal>
      )}

      {del && (
        <Modal title={`Remove “${del.name}”?`} onClose={() => setDel(null)} footer={<>
          <Button variant="secondary" onClick={() => setDel(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => { office.deleteService(del.id); setDel(null); }}>Remove</Button>
        </>}>
          <p className="text-[13px] text-slate-600">It will no longer be available for new quotations. The removal is recorded in the change history.</p>
        </Modal>
      )}
    </>
  );
}
