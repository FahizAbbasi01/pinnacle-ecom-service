"use client";

import Link from "next/link";
import { use, useState } from "react";
import { ArrowLeft, Lock, MessageCircle, Phone, Send } from "lucide-react";
import { useCRM } from "@/components/crm-store";
import { DeleteButton } from "@/components/delete-button";
import { useRouter } from "next/navigation";
import { useActor, PersonSelect, waLink } from "@/components/crm/common";
import { PriorityBadge, SlaTimer, slaText } from "@/components/crm/sla";
import { Button, Field, Loading, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty } from "@/components/ui";
import { TICKET_STATUS, type TicketStatus } from "@/lib/crm-types";
import { fmtDt, dt } from "@/lib/dates";

export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const crm = useCRM();
  const router = useRouter();
  const { me, nameOf, ticketPeople, can, inScope } = useActor();
  const canUpdate = can("crm/complaints", 2);
  const isFull = can("crm/complaints", 3);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<TicketStatus | "">("");

  if (!crm) return <Loading />;
  const t = crm.ticket(id);
  if (!t) return <Card><Empty>Ticket not found. <Link href="/crm/complaints" className="text-brand-600">Back</Link></Empty></Card>;
  if (!inScope("crm/complaints", [t.assigneeId, t.createdById])) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />This ticket is assigned to someone else.</div></Card>;

  const active = t.status === "open" || t.status === "in_progress";
  const staff = ticketPeople.some((p) => p.id === t.assigneeId) ? ticketPeople : [{ id: t.assigneeId, name: nameOf(t.assigneeId), dept: "" }, ...ticketPeople];
  /** Full control, or the person holding / who raised the ticket, can pass it on. */
  const canPass = isFull || (canUpdate && active && (t.assigneeId === me || t.createdById === me));
  const statusOptions: TicketStatus[] = !isFull ? ["in_progress", "resolved"] : ["open", "in_progress", "resolved", "closed"];
  const due = crm.ticketDue(t);

  const submit = () => {
    crm.addTicketNote(t.id, { byId: me, text: note.trim() || `Status changed to ${TICKET_STATUS[status as TicketStatus].label}` }, status || undefined);
    setNote(""); setStatus("");
  };

  return (
    <>
      <Link href="/crm/complaints" className="mb-3 flex w-fit items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> Complaints & queries</Link>

      <div className="mb-4 rounded-2xl border border-navy-100/70 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-400">{t.id}</span>
          <PriorityBadge p={t.priority} />
          <Badge>{t.type}</Badge>
          <Badge color={crm.isOverdue(t) ? "red" : TICKET_STATUS[t.status].color}>{crm.isOverdue(t) ? "Late" : TICKET_STATUS[t.status].label}</Badge>
        </div>
        <h1 className="mt-1.5 text-lg font-bold text-navy-900">{t.subject}</h1>
        {t.description && <p className="mt-1 text-[13px] text-navy-800">{t.description}</p>}
        <div className="mt-4 grid gap-4 border-t border-navy-50 pt-4 sm:grid-cols-3">
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Customer</div>
            <div className="text-sm font-bold text-navy-900">{t.clientId ? <Link href={`/crm/clients/${t.clientId}`} className="hover:text-brand-600">{t.customerName}</Link> : t.customerName}</div>
            <div className="mt-1.5 flex gap-2">
              <a href={`tel:${t.phone}`}><Button size="sm" variant="secondary"><Phone size={12} /> {t.phone}</Button></a>
              <a href={waLink(t.whatsapp)} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary"><MessageCircle size={12} /> WhatsApp</Button></a>
            </div>
          </div>
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Deadline · {slaText(t.priority, crm)}</div>
            <div className="mb-1 text-xs text-slate-500">Opened {fmtDt(t.createdAt, crm.today)} · due {fmtDt(dt(due), crm.today)}</div>
            <SlaTimer t={t} crm={crm} />
          </div>
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Assigned to</div>
            {!canPass ? <div className="text-sm font-bold text-navy-900">{nameOf(t.assigneeId)}</div> : (
              <>
                <PersonSelect value={t.assigneeId} people={staff} className="mt-0.5"
                  onChange={(v) => { if (v === t.assigneeId) return; crm.addTicketNote(t.id, { byId: me, text: `Passed on from ${nameOf(t.assigneeId)} to ${nameOf(v)}` }); crm.updateTicket(t.id, { assigneeId: v }); }} />
                <div className="mt-1 text-[11px] text-slate-400 print:hidden">Change to pass it to another person or department</div>
              </>
            )}
            {t.createdById && <div className="mt-2 text-xs text-slate-500">Raised by <b className="text-navy-900">{nameOf(t.createdById)}</b></div>}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card title="Update" className="lg:col-span-2">
          <div className="space-y-3">
            <Field label="Note / resolution"><Textarea rows={4} value={note} placeholder="What was done, what the customer said…" onChange={(e) => setNote(e.target.value)} /></Field>
            <Field label="Change status">
              <Select value={status} onChange={(e) => setStatus(e.target.value as TicketStatus | "")}
                options={[{ value: "", label: `Keep: ${TICKET_STATUS[t.status].label}` }, ...statusOptions.filter((s) => s !== t.status).map((s) => ({ value: s, label: TICKET_STATUS[s].label }))]} />
            </Field>
            <Button className="w-full" disabled={!note.trim() && !status} onClick={submit}><Send size={14} /> Save update</Button>
            {isFull && active && (
              <Button variant="secondary" className="w-full" onClick={() => crm.addTicketNote(t.id, { byId: me, text: "Closed directly by management" }, "closed")}>Close ticket now</Button>
            )}
            <DeleteButton size="md" className="w-full" what={`Complaint ${t.id}`} onConfirm={() => { crm.deleteTicket(t.id, me); router.push("/crm/complaints"); }} />
          </div>
        </Card>
        <Card title={`Activity (${t.notes.length + 1})`} className="lg:col-span-3">
          <ol className="relative ml-2 border-l-2 border-navy-100">
            {[...t.notes].reverse().map((n, i) => (
              <li key={i} className="relative mb-5 pl-6">
                <span className="absolute -left-[9px] top-0.5 h-4 w-4 rounded-full bg-brand-500 ring-4 ring-white" />
                <div className="text-xs text-slate-500"><b className="text-navy-900">{nameOf(n.byId)}</b> · {fmtDt(n.at, crm.today)}</div>
                <p className="mt-0.5 text-[13px] text-navy-800">{n.text}</p>
              </li>
            ))}
            <li className="relative pl-6">
              <span className="absolute -left-[9px] top-0.5 h-4 w-4 rounded-full bg-navy-200 ring-4 ring-white" />
              <div className="text-xs text-slate-500"><b className="text-navy-900">Ticket created</b> · {fmtDt(t.createdAt, crm.today)}</div>
              <p className="mt-0.5 text-[13px] text-navy-800">{t.createdById ? `Raised by ${nameOf(t.createdById)}` : `Assigned to ${nameOf(t.assigneeId)}`}</p>
            </li>
          </ol>
        </Card>
      </div>
    </>
  );
}
