"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { ArrowLeft, Archive, ArchiveRestore, GitMerge, Lock, MessageCircle, Pencil, Phone, Trash2 } from "lucide-react";
import { useCRM } from "@/components/crm-store";
import { useActor, waLink } from "@/components/crm/common";
import { visibleClientIds } from "@/components/crm/scope";
import { ClientFormModal } from "@/components/crm/client-form";
import { Avatar } from "@/components/hr/common";
import { Button, Field, Loading, Modal, Select } from "@/components/forms";
import { Badge, Card, Empty } from "@/components/ui";
import { LEAD_STATUS, TICKET_STATUS } from "@/lib/crm-types";
import { SLA } from "@/lib/policy";
import { fmtDate, fmtDt } from "@/lib/dates";

function Row({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-2 py-1.5 text-[13px]">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-navy-900">{value || <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}

export default function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const crm = useCRM();
  const actor = useActor();
  const { nameOf, can, isSA } = actor;
  const canEdit = can("crm/clients", 2);
  const isFull = can("crm/clients", 3);
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [merging, setMerging] = useState(false);
  const [mergeInto, setMergeInto] = useState("");
  const [deleting, setDeleting] = useState(false);

  if (!crm) return <Loading />;
  const c = crm.client(id);
  if (!c) return <Card><Empty>Client not found. <Link className="text-brand-600" href="/crm/clients">Back to clients</Link></Empty></Card>;
  const allowed = visibleClientIds(crm, actor);
  if (!can("crm/clients") || (allowed && !allowed.has(c.id))) {
    return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />This client isn&apos;t linked to your work.</div></Card>;
  }

  const key = (c.businessName ?? "").toLowerCase();
  const leads = crm.leads.filter((l) => l.clientId === c.id || (key && (l.businessName ?? "").toLowerCase() === key));
  const tickets = crm.tickets.filter((t) => t.clientId === c.id);
  const comms = [
    ...crm.calls.filter((x) => x.phone === c.phone || (key && (x.clientName ?? "").toLowerCase().includes(key))).map((x) => ({ kind: `${x.type} call`, ...x })),
    ...crm.chats.filter((x) => x.phone === c.phone || (key && (x.clientName ?? "").toLowerCase().includes(key))).map((x) => ({ kind: x.channel, ...x })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);

  return (
    <>
      <Link href="/crm/clients" className="mb-3 flex w-fit items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> Clients</Link>

      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-2xl border border-navy-100/70 bg-white p-4 sm:p-5">
        <Avatar name={c.businessName || c.name} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold text-navy-900">{c.businessName || c.name}</h1>
          <div className="text-[13px] text-slate-500">{c.name} · {c.city} · {c.id}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {c.archived && <Badge color="red">Archived</Badge>}
            <Badge>Client since {fmtDate(c.createdAt.slice(0, 10))}</Badge>
          </div>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <a href={`tel:${c.phone}`} className="flex-1 sm:flex-none"><Button variant="secondary" className="w-full"><Phone size={14} /> Call</Button></a>
          <a href={waLink(c.whatsapp || c.phone)} target="_blank" rel="noreferrer" className="flex-1 sm:flex-none"><Button variant="secondary" className="w-full"><MessageCircle size={14} /> WhatsApp</Button></a>
          {canEdit && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil size={14} /> Edit</Button>}
          {isFull && <>
            <Button variant="secondary" onClick={() => crm.archiveClient(c.id, !c.archived)}>{c.archived ? <><ArchiveRestore size={14} /> Restore</> : <><Archive size={14} /> Archive</>}</Button>
            <Button variant="secondary" onClick={() => setMerging(true)}><GitMerge size={14} /> Merge</Button>
            {isSA && <Button variant="secondary" className="!text-rose-600" onClick={() => setDeleting(true)}><Trash2 size={14} /> Delete</Button>}
          </>}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Customer">
          <dl>
            <Row label="Name" value={c.name} />
            <Row label="Contact #" value={c.phone} />
            <Row label="WhatsApp #" value={c.whatsapp} />
            {canEdit && <Row label="CNIC #" value={c.cnic} />}
            <Row label="City" value={c.city} />
            <Row label="Address" value={c.address} />
          </dl>
        </Card>
        <Card title="Business">
          <dl>
            <Row label="Business name" value={c.businessName} />
            <Row label="Business contact #" value={c.businessPhone} />
            <Row label="Business address" value={c.businessAddress} />
          </dl>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card title={`Leads (${leads.length})`}>
          {leads.length === 0 ? <Empty>No leads</Empty> : (
            <ul className="divide-y divide-navy-50">
              {leads.map((l) => (
                <li key={l.id}>
                  <Link href={`/crm/leads/${l.id}`} className="flex items-center justify-between gap-2 py-2.5 text-[13px]">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-navy-900">{l.interest}</div>
                      <div className="text-xs text-slate-500">{l.source} · {nameOf(l.agentId)}</div>
                    </div>
                    <Badge color={LEAD_STATUS[l.status].color}>{LEAD_STATUS[l.status].label}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={`Complaints & queries (${tickets.length})`}>
          {tickets.length === 0 ? <Empty>No tickets</Empty> : (
            <ul className="divide-y divide-navy-50">
              {tickets.map((t) => (
                <li key={t.id}>
                  <Link href={`/crm/complaints/${t.id}`} className="flex items-center justify-between gap-2 py-2.5 text-[13px]">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-navy-900">{t.subject}</div>
                      <div className="text-xs text-slate-500">{t.id} · {t.type} · {SLA[t.priority].label}</div>
                    </div>
                    <Badge color={crm.isOverdue(t) ? "red" : TICKET_STATUS[t.status].color}>{crm.isOverdue(t) ? "Overdue" : TICKET_STATUS[t.status].label}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Recent calls & chats">
          {comms.length === 0 ? <Empty>No calls or chats</Empty> : (
            <ul className="divide-y divide-navy-50">
              {comms.map((x) => (
                <li key={x.id} className="py-2.5 text-[13px]">
                  <div className="flex justify-between gap-2"><span className="font-medium text-navy-900">{x.purpose}</span><Badge color="navy">{x.kind}</Badge></div>
                  <div className="text-xs text-slate-500">{fmtDt(x.at, crm.today)} · {nameOf(x.agentId)}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {editing && (
        <ClientFormModal title="Edit client" initial={c} phoneTaken={(ph) => { const x = crm.clientByPhone(ph, c.id); return x ? `This number already exists (${x.name}).` : undefined; }} onClose={() => setEditing(false)} onSave={(d) => { crm.saveClient({ ...c, ...d }); setEditing(false); }} />
      )}
      {merging && (
        <Modal
          title={`Merge ${c.businessName || c.name} into…`}
          onClose={() => setMerging(false)}
          footer={<>
            <Button variant="secondary" onClick={() => setMerging(false)}>Cancel</Button>
            <Button disabled={!mergeInto} onClick={() => { crm.mergeClients(c.id, mergeInto); router.push(`/crm/clients/${mergeInto}`); }}>Merge</Button>
          </>}
        >
          <p className="mb-3 text-[13px] text-slate-600">Use this for duplicates. All leads and tickets move to the client you pick, and this profile is removed.</p>
          <Field label="Keep this client">
            <Select value={mergeInto} onChange={(e) => setMergeInto(e.target.value)}
              options={[{ value: "", label: "Choose a client…" }, ...crm.clients.filter((x) => x.id !== c.id).map((x) => ({ value: x.id, label: `${x.businessName || x.name} – ${x.name}, ${x.phone}` }))]} />
          </Field>
        </Modal>
      )}
      {deleting && (
        <Modal
          title="Move client to Trash?"
          onClose={() => setDeleting(false)}
          footer={<>
            <Button variant="secondary" onClick={() => setDeleting(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => { crm.deleteClient(c.id); router.push("/crm/clients"); }}>Move to Trash</Button>
          </>}
        >
          <p className="text-[13px] text-slate-600">The profile moves to Trash for 2 days (Settings → Trash) and can be restored, with its links. Its leads and tickets stay. Use <b>Archive</b> to only hide the client.</p>
        </Modal>
      )}
    </>
  );
}
