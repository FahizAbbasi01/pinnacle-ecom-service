"use client";

import { useQueryAction } from "@/components/quick-actions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Plus, Settings2, AlertTriangle, Inbox, Timer, CheckCircle2 } from "lucide-react";
import { useCRM } from "@/components/crm-store";
import { useActor, Pills, PersonSelect, SearchInput, PHONE_RE, formatPhone } from "@/components/crm/common";
import { PRIORITIES, PriorityBadge, SlaTimer, slaText } from "@/components/crm/sla";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { TICKET_STATUS, type TicketType } from "@/lib/crm-types";
import { SLA, type Priority } from "@/lib/policy";
import { fmtDt } from "@/lib/dates";

type View = "active" | "overdue" | "raised" | "resolved" | "all";
const TYPES: TicketType[] = ["Complain", "Query", "Request"];

export default function ComplaintsPage() {
  const crm = useCRM();
  const { me, isSA, nameOf, ticketPeople, can, scope, inScope, myDept } = useActor();
  const own = scope("crm/complaints") === "own";
  const canAdd = can("crm/complaints", 2);
  const router = useRouter();
  const [view, setView] = useState<View>("active");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [prio, setPrio] = useState("");
  const [who, setWho] = useState("");
  const [adding, setAdding] = useState(false);
  const [slaOpen, setSlaOpen] = useState(false);
  const [tried, setTried] = useState(false);
  useQueryAction("new", () => { if (canAdd) { setTried(false); setAdding(true); } });
  useQueryAction("view", (v) => setView(v as View));
  const [d, setD] = useState({ clientId: "", customerName: "", whatsapp: "", phone: "", type: "Complain" as TicketType, priority: "high" as Priority, subject: "", description: "", assigneeId: "" });

  const base = useMemo(() => (crm ? crm.tickets.filter((t) => inScope("crm/complaints", [t.assigneeId, t.createdById])) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [crm, me, own, myDept]);
  const active = (t: (typeof base)[number]) => t.status === "open" || t.status === "in_progress";

  const rows = useMemo(() => {
    if (!crm) return [];
    const s = q.trim().toLowerCase();
    return base
      .filter((t) =>
        (view === "all" || (view === "active" ? active(t) : view === "overdue" ? crm.isOverdue(t) : view === "raised" ? t.createdById === me && t.assigneeId !== me : !active(t))) &&
        (!type || t.type === type) && (!prio || t.priority === prio) && (!who || t.assigneeId === who) &&
        (!s || [t.id, t.customerName, t.subject, t.whatsapp, t.phone].some((v) => v.toLowerCase().includes(s))))
      .sort((a, b) => (active(a) && active(b) ? crm.ticketDue(a).getTime() - crm.ticketDue(b).getTime() : b.createdAt.localeCompare(a.createdAt)));
  }, [crm, base, q, view, type, prio, who]);

  if (!crm) return <Loading />;
  const open = base.filter(active);
  const overdue = base.filter((t) => crm.isOverdue(t));
  const soon = open.filter((t) => !crm.isOverdue(t) && crm.ticketDue(t).getTime() - crm.now.getTime() < 2 * 3600_000);
  const resolvedToday = base.filter((t) => t.resolvedAt?.startsWith(crm.today)).length;
  const staff = ticketPeople;
  const raised = base.filter((t) => t.createdById === me && t.assigneeId !== me);
  const errs = {
    customerName: !d.customerName.trim() ? "Customer name is required" : "",
    whatsapp: !PHONE_RE.test(d.whatsapp) ? "Use format 0300-1234567" : "",
    phone: d.phone && !PHONE_RE.test(d.phone) ? "Use format 0300-1234567" : "",
    subject: !d.subject.trim() ? "Write a short subject" : "",
    assigneeId: !d.assigneeId ? "Choose who will handle it" : "",
  };

  const pickClient = (id: string) => {
    const c = crm.client(id);
    setD({ ...d, clientId: id, customerName: c ? `${c.name}${c.businessName ? ` (${c.businessName})` : ""}` : "", whatsapp: c?.whatsapp || c?.phone || "", phone: c?.phone ?? "" });
  };

  const save = () => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    const id = crm.addTicket({
      customerName: d.customerName.trim(), whatsapp: d.whatsapp, phone: d.phone || d.whatsapp, clientId: d.clientId || undefined,
      type: d.type, priority: d.priority, subject: d.subject.trim(), description: d.description.trim(), assigneeId: d.assigneeId, createdById: me,
    });
    setAdding(false);
    router.push(`/crm/complaints/${id}`);
  };

  return (
    <>
      <PageHeader
        title={own ? "My Tickets" : "Complaints & Queries"}
        subtitle="Customer complaints, questions and requests – each with a deadline"
        right={
          <div className="flex gap-2">
            {isSA && <Button variant="secondary" onClick={() => setSlaOpen(true)}><Settings2 size={14} /> <span className="hidden sm:inline">Deadline rules</span></Button>}
            {canAdd && <Button onClick={() => { setTried(false); setD((x) => ({ ...x, assigneeId: "" })); setAdding(true); }}><Plus size={15} /> New ticket</Button>}
          </div>
        }
      />

      {overdue.length > 0 && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-800">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div><b>{overdue.length} late (past deadline):</b> {overdue.map((t) => `${t.id} (${nameOf(t.assigneeId)})`).join(" · ")}</div>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open" color="sky" value={String(open.length)} icon={Inbox} hint={`${open.filter((t) => t.type === "Complain").length} complaints`} />
        <Stat label="Late" value={String(overdue.length)} icon={AlertTriangle} tone={overdue.length ? "bad" : "good"} hint={overdue.length ? "Fix these first" : "Nothing late"} />
        <Stat label="Due in next 2 hours" value={String(soon.length)} icon={Timer} tone={soon.length ? "warn" : "default"} hint="Very High tickets first" />
        <Stat label="Resolved today" value={String(resolvedToday)} icon={CheckCircle2} tone="good" />
      </div>

      <div className="mb-3">
        <Pills<View> value={view} onChange={setView} items={[
          { id: "active", label: "Open", count: open.length },
          { id: "overdue", label: "Late", count: overdue.length },
          ...(raised.length ? [{ id: "raised" as View, label: "Passed on by me", count: raised.length }] : []),
          { id: "resolved", label: "Resolved & closed", count: base.length - open.length },
          { id: "all", label: "All", count: base.length },
        ]} />
      </div>

      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
          <SearchInput value={q} onChange={setQ} placeholder="Search ticket #, customer, subject, number" />
          <Select value={type} onChange={(e) => setType(e.target.value)} options={[{ value: "", label: "All types" }, ...TYPES]} className="!w-auto flex-1 sm:!w-36 sm:flex-none" />
          <Select value={prio} onChange={(e) => setPrio(e.target.value)} options={[{ value: "", label: "All priorities" }, ...PRIORITIES.map((p) => ({ value: p, label: SLA[p].label }))]} className="!w-auto flex-1 sm:!w-40 sm:flex-none" />
          {!own && <PersonSelect value={who} onChange={setWho} people={staff} allLabel="Everyone" className="!w-auto flex-1 sm:!w-40 sm:flex-none" />}
        </div>
        {rows.length === 0 ? <Empty>No tickets here</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((t) => (
              <li key={t.id}>
                <Link href={`/crm/complaints/${t.id}`} className={`flex items-center gap-3 px-4 py-3 hover:bg-navy-50/50 sm:px-5 ${crm.isOverdue(t) ? "bg-rose-50/40" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-400">{t.id}</span>
                      <PriorityBadge p={t.priority} />
                      <Badge>{t.type}</Badge>
                      <Badge color={TICKET_STATUS[t.status].color}>{TICKET_STATUS[t.status].label}</Badge>
                    </div>
                    <div className="mt-1 truncate text-[13px] font-semibold text-navy-900">{t.subject}</div>
                    <div className="truncate text-xs text-slate-500">{t.customerName} · {t.createdById && t.createdById !== t.assigneeId ? `${nameOf(t.createdById)} → ` : ""}{nameOf(t.assigneeId)} · {fmtDt(t.createdAt, crm.today)}</div>
                  </div>
                  <SlaTimer t={t} crm={crm} compact />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {adding && (
        <Modal wide title="New complaint / query / request" onClose={() => setAdding(false)} footer={<>
          <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
          <Button onClick={save}>Create ticket</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Existing client (optional)" className="sm:col-span-2">
              <Select value={d.clientId} onChange={(e) => pickClient(e.target.value)} options={[{ value: "", label: "New / walk-in customer" }, ...crm.clients.filter((c) => !c.archived).map((c) => ({ value: c.id, label: `${c.businessName || c.name} – ${c.name}` }))]} />
            </Field>
            <Field label="Customer name *" error={tried ? errs.customerName : ""}><Input value={d.customerName} onChange={(e) => setD({ ...d, customerName: e.target.value })} /></Field>
            <Field label="WhatsApp # *" error={tried ? errs.whatsapp : ""}><Input inputMode="tel" placeholder="0300-1234567" value={d.whatsapp} onChange={(e) => setD({ ...d, whatsapp: formatPhone(e.target.value) })} /></Field>
            <Field label="Contact #" error={tried ? errs.phone : ""}><Input inputMode="tel" placeholder="Same as WhatsApp if empty" value={d.phone} onChange={(e) => setD({ ...d, phone: formatPhone(e.target.value) })} /></Field>
            <Field label="Type"><Select value={d.type} onChange={(e) => setD({ ...d, type: e.target.value as TicketType })} options={TYPES} /></Field>
            <Field label="Priority" hint={`Must be resolved within ${slaText(d.priority, crm)}`}>
              <Select value={d.priority} onChange={(e) => setD({ ...d, priority: e.target.value as Priority })} options={PRIORITIES.map((p) => ({ value: p, label: `${SLA[p].label} – ${slaText(p, crm)}` }))} />
            </Field>
            <Field label="Assign to *" error={tried ? errs.assigneeId : ""} hint="Not your work? Give it to the supervisor of that department.">
              <PersonSelect value={d.assigneeId} onChange={(v) => setD({ ...d, assigneeId: v })} people={staff} allLabel="Choose person / department…" />
            </Field>
            <Field label="Subject *" error={tried ? errs.subject : ""} className="sm:col-span-2"><Input value={d.subject} placeholder="e.g. Orders not syncing" onChange={(e) => setD({ ...d, subject: e.target.value })} /></Field>
            <Field label="Details" className="sm:col-span-2"><Textarea rows={3} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {slaOpen && (
        <Modal title="Deadline rules" onClose={() => setSlaOpen(false)} footer={<Button onClick={() => setSlaOpen(false)}>Done</Button>}>
          <p className="mb-3 text-xs text-slate-500">Deadline for each priority. Working days are Monday–Saturday; Sundays and holidays are skipped. Changes apply to open tickets straight away.</p>
          <div className="space-y-2">
            {PRIORITIES.map((p) => {
              const r = crm.sla[p];
              const hours = r.hours !== undefined;
              return (
                <div key={p} className="flex items-center gap-2 rounded-xl p-2 ring-1 ring-navy-100">
                  <div className="w-24"><PriorityBadge p={p} /></div>
                  <Input type="number" min={1} className="!w-20" value={hours ? r.hours : r.workingDays}
                    onChange={(e) => { const n = Math.max(1, Number(e.target.value) || 1); crm.setSla(p, hours ? { hours: n } : { workingDays: n }); }} />
                  <Select className="flex-1" value={hours ? "h" : "d"} options={[{ value: "h", label: "hours" }, { value: "d", label: "working days" }]}
                    onChange={(e) => crm.setSla(p, e.target.value === "h" ? { hours: r.workingDays ? r.workingDays * 8 : 2 } : { workingDays: Math.max(1, Math.round((r.hours ?? 8) / 8)) })} />
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-400">From the requirements: Very High 2 hours · High 1–2 · Medium 2–4 · Low 5–7 working days (the upper limit is used).</p>
        </Modal>
      )}
    </>
  );
}

