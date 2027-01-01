"use client";

import { useQueryAction } from "@/components/quick-actions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { ChevronRight, Download, Plus, Upload, MapPin, Phone } from "lucide-react";
import { useCRM } from "@/components/crm-store";
import { useActor, SearchInput, downloadCsv, parseCsv } from "@/components/crm/common";
import { visibleClientIds } from "@/components/crm/scope";
import { ClientFormModal, emptyClient, validateClient, type ClientDraft } from "@/components/crm/client-form";
import { Avatar } from "@/components/hr/common";
import { Button, Loading, Select } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";

const COLS: (keyof ClientDraft)[] = ["name", "phone", "whatsapp", "cnic", "city", "address", "businessName", "businessPhone", "businessAddress"];
const COL_LABELS = ["Customer Name", "Customer Contact #", "Customer WhatsApp #", "Customer CNIC #", "Customer City", "Address", "Business Name", "Business Contact #", "Business Address"];

export default function ClientsPage() {
  const crm = useCRM();
  const actor = useActor();
  const { can, scope } = actor;
  const canEdit = can("crm/clients", 2);
  const isFull = can("crm/clients", 3);
  const limited = scope("crm/clients") !== "all";
  const router = useRouter();
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  useQueryAction("new", () => setAdding(true));

  const rows = useMemo(() => {
    if (!crm) return [];
    const mine = visibleClientIds(crm, actor);
    const s = q.trim().toLowerCase();
    return crm.clients.filter((c) =>
      (!mine || mine.has(c.id)) &&
      (showArchived ? c.archived : !c.archived) &&
      (!city || c.city === city) &&
      (!s || [c.name, c.businessName, c.phone, c.whatsapp, c.cnic, c.city].some((v) => v.toLowerCase().includes(s))),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crm, q, city, showArchived, actor.me, actor.role]);

  if (!crm) return <Loading />;
  const cities = Array.from(new Set(crm.clients.map((c) => c.city))).sort();

  const doImport = async (f?: File) => {
    if (!f) return;
    const table = parseCsv(await f.text());
    if (table.length < 2) return setImportMsg("The file has no rows.");
    const head = table[0].map((h) => h.trim().toLowerCase());
    const idx = COLS.map((k, i) => {
      const a = head.indexOf(COL_LABELS[i].toLowerCase());
      return a >= 0 ? a : head.indexOf(k.toLowerCase());
    });
    if (idx[0] < 0 || idx[1] < 0) return setImportMsg('The first row must have the column names. "Customer Name" and "Customer Contact #" are required – download the template to see the format.');
    const good: ClientDraft[] = [];
    let bad = 0;
    for (const r of table.slice(1)) {
      const d = Object.fromEntries(COLS.map((k, i) => [k, (idx[i] >= 0 ? r[idx[i]] ?? "" : "").trim()])) as ClientDraft;
      if (!d.city) d.city = "Lahore";
      if (Object.keys(validateClient(d)).length) bad++;
      else good.push(d);
    }
    const n = good.length ? crm.importClients(good) : 0;
    setImportMsg(`Imported ${n} client${n === 1 ? "" : "s"}.${bad ? ` ${bad} row${bad === 1 ? "" : "s"} skipped (missing name, or phone not in 0300-1234567 format).` : ""}`);
    if (file.current) file.current.value = "";
  };

  return (
    <>
      <PageHeader
        title={limited ? "My Clients" : "Client Profiles"}
        subtitle={limited ? "Clients linked to your work" : `${crm.clients.filter((c) => !c.archived).length} active clients`}
        right={canEdit && (
          <div className="flex flex-wrap gap-2">
            {isFull && <>
              <input ref={file} type="file" accept=".csv" className="hidden" onChange={(e) => doImport(e.target.files?.[0])} />
              <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => file.current?.click()}><Upload size={14} /> Import</Button>
              <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => downloadCsv(`clients-${crm.today}.csv`, COL_LABELS, rows.map((c) => COLS.map((k) => c[k])))}><Download size={14} /> Export</Button>
            </>}
            <Button onClick={() => setAdding(true)}><Plus size={15} /> Add client</Button>
          </div>
        )}
      />

      {importMsg && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-brand-50 px-4 py-2.5 text-[13px] text-brand-800">
          <span className="flex-1">{importMsg}</span>
          <button className="text-xs font-semibold underline" onClick={() => downloadCsv("clients-template.csv", COL_LABELS, [["Ali Raza", "0300-1234567", "0300-1234567", "35202-1234567-1", "Lahore", "House 1, Johar Town", "Raza Traders", "042-35000000", "Shop 4, Hall Road, Lahore"]])}>Download template</button>
          <button className="text-xs" onClick={() => setImportMsg(null)}>Dismiss</button>
        </div>
      )}

      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
          <SearchInput value={q} onChange={setQ} placeholder="Search name, business, phone, CNIC" />
          <Select value={city} onChange={(e) => setCity(e.target.value)} options={[{ value: "", label: "All cities" }, ...cities]} className="!w-auto flex-1 sm:!w-40 sm:flex-none" />
          {isFull && (
            <Button variant={showArchived ? "navy" : "secondary"} onClick={() => setShowArchived(!showArchived)}>{showArchived ? "Showing archived" : "Archived"}</Button>
          )}
        </div>
        {rows.length === 0 ? <Empty>No clients found</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((c) => {
              const leads = crm.leads.filter((l) => l.clientId === c.id).length;
              const open = crm.tickets.filter((t) => t.clientId === c.id && (t.status === "open" || t.status === "in_progress")).length;
              return (
                <li key={c.id}>
                  <Link href={`/crm/clients/${c.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-navy-50/50 active:bg-navy-50 sm:px-5">
                    <Avatar name={c.businessName || c.name} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-navy-900">{c.businessName || c.name}</div>
                      <div className="flex flex-wrap gap-x-3 text-xs text-slate-500">
                        <span>{c.name}</span>
                        <span className="tabular flex items-center gap-1"><Phone size={11} />{c.phone}</span>
                        <span className="flex items-center gap-1"><MapPin size={11} />{c.city}</span>
                      </div>
                    </div>
                    <div className="hidden gap-1.5 sm:flex">
                      {leads > 0 && <Badge color="navy">{leads} lead{leads > 1 ? "s" : ""}</Badge>}
                      {open > 0 && <Badge color="amber">{open} open ticket{open > 1 ? "s" : ""}</Badge>}
                    </div>
                    <ChevronRight size={18} className="shrink-0 text-slate-300" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {adding && (
        <ClientFormModal
          title="Add client"
          initial={emptyClient}
          onClose={() => setAdding(false)}
          phoneTaken={(ph) => { const x = crm.clientByPhone(ph); return x ? `This number already exists (${x.name}).` : undefined; }}
          onSave={(d) => { const id = crm.addClient(d); if (!id) return; setAdding(false); router.push(`/crm/clients/${id}`); }}
        />
      )}
    </>
  );
}
