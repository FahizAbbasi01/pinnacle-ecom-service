"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { ArrowLeft, Lock, MessageCircle, Phone, UserCheck, XCircle, Check } from "lucide-react";
import { useCRM } from "@/components/crm-store";
import { DeleteButton } from "@/components/delete-button";
import { useActor, PersonSelect, waLink } from "@/components/crm/common";
import { Button, Field, Input, Loading, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty } from "@/components/ui";
import { LEAD_STATUS, type LeadStatus } from "@/lib/crm-types";
import { addDays, fmtDate, fmtDt, parseDt } from "@/lib/dates";

const ordinal = (n: number) => (n === 1 ? "1st contact" : n === 2 ? "2nd contact" : `Follow-up #${n - 2}`);

export default function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const crm = useCRM();
  const { me, nameOf, employees, can, inScope } = useActor();
  const canLog = can("crm/leads", 2);
  const isFull = can("crm/leads", 3);
  const router = useRouter();
  const [form, setForm] = useState<{ channel: "Call" | "Chat"; response: string; status: LeadStatus; nextDate: string; nextTime: string } | null>(null);
  const [saved, setSaved] = useState("");
  const [noteEdit, setNoteEdit] = useState<string | null>(null);

  if (!crm) return <Loading />;
  const l = crm.lead(id);
  if (!l) return <Card><Empty>Lead not found. <Link href="/crm/leads" className="text-brand-600">Back</Link></Empty></Card>;
  if (!inScope("crm/leads", [l.agentId])) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />This lead is assigned to someone else.</div></Card>;

  const logs = crm.followUpsOf(l.id);
  const closed = l.status === "converted" || l.status === "lost";
  const late = l.nextFollowUpAt && parseDt(l.nextFollowUpAt) < crm.now && !closed;
  const f = form ?? {
    channel: "Call" as const, response: "", status: (l.status === "new" ? "contacted" : "follow_up") as LeadStatus,
    nextDate: addDays(crm.today, 2), nextTime: "11:00",
  };
  const setF = (p: Partial<typeof f>) => setForm({ ...f, ...p });
  const sales = employees.filter((e) => e.department === "Sales").map((e) => ({ id: e.id, name: e.name }));
  const needsNext = f.status !== "converted" && f.status !== "lost";

  const submit = () => {
    crm.logFollowUp(l.id, { at: crm.nowDt, channel: f.channel, response: f.response.trim(), agentId: me }, f.status, needsNext ? `${f.nextDate}T${f.nextTime}` : undefined);
    if (f.status === "converted") crm.convertLead(l.id);
    setForm(null);
    setSaved(`${ordinal(logs.length + 1)} saved${needsNext ? ` · next follow-up ${fmtDt(`${f.nextDate}T${f.nextTime}`, crm.today)}` : ""}`);
  };

  return (
    <>
      <Link href="/crm/leads" className="mb-3 flex w-fit items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> Leads</Link>
      {saved && <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-800">{saved}</div>}

      <div className="mb-4 rounded-2xl border border-navy-100/70 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-navy-900">{l.businessName || l.clientName}</h1>
              <Badge color={LEAD_STATUS[l.status].color}>{LEAD_STATUS[l.status].label}</Badge>
            </div>
            <div className="text-[13px] text-slate-500">{l.clientName} · {l.phone} · {l.city}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <Badge color="navy">{l.source}{l.sourceNote ? ` · ${l.sourceNote}` : ""}</Badge>
              <Badge color="brand">{l.interest}</Badge>
              <Badge>Added {fmtDate(l.createdAt.slice(0, 10))}</Badge>
            </div>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <a href={`tel:${l.phone}`} className="flex-1"><Button variant="secondary" className="w-full"><Phone size={14} /> Call</Button></a>
            <a href={waLink(l.phone)} target="_blank" rel="noreferrer" className="flex-1"><Button variant="secondary" className="w-full"><MessageCircle size={14} /> WhatsApp</Button></a>
            <DeleteButton size="md" what={`Lead ${l.clientName} (${l.phone})`} onConfirm={() => { crm.deleteLeads([l.id], me); router.push("/crm/leads"); }} />
          </div>
        </div>
        <div className="mt-4 rounded-xl bg-brand-50/70 p-3 ring-1 ring-brand-100">
          <div className="flex items-center gap-2">
            <div className="text-xs font-semibold text-brand-700">Interested in: {l.interest}</div>
            {canLog && noteEdit === null && <button className="ml-auto text-xs font-semibold text-brand-600 print:hidden" onClick={() => setNoteEdit(l.interestNote ?? "")}>{l.interestNote ? "Edit" : "Add details"}</button>}
          </div>
          {noteEdit === null ? (
            <p className="mt-1 whitespace-pre-line text-[13px] text-navy-800">{l.interestNote || <span className="text-slate-400">No details written yet.</span>}</p>
          ) : (
            <div className="mt-2 space-y-2">
              <Textarea rows={3} value={noteEdit} placeholder="What exactly does the customer want? Budget, timing, best time to call…" onChange={(e) => setNoteEdit(e.target.value)} />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => setNoteEdit(null)}>Cancel</Button>
                <Button size="sm" onClick={() => { crm.updateLead(l.id, { interestNote: noteEdit.trim() || undefined }); setNoteEdit(null); setSaved("Details saved"); }}>Save</Button>
              </div>
            </div>
          )}
        </div>
        <div className="mt-4 grid gap-3 border-t border-navy-50 pt-4 sm:grid-cols-3">
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Next follow-up</div>
            <div className={`text-sm font-bold ${late ? "text-rose-600" : "text-navy-900"}`}>{l.nextFollowUpAt ? `${fmtDt(l.nextFollowUpAt, crm.today)}${late ? " (overdue)" : ""}` : closed ? "—" : "Not set"}</div>
          </div>
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Agent</div>
            {isFull ? (
              <PersonSelect value={l.agentId} onChange={(v) => { crm.updateLead(l.id, { agentId: v }); setSaved(`Reassigned to ${nameOf(v)}`); }} people={sales} className="mt-0.5" />
            ) : <div className="text-sm font-bold text-navy-900">{nameOf(l.agentId)}</div>}
          </div>
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Client profile</div>
            {l.clientId ? <Link href={`/crm/clients/${l.clientId}`} className="text-sm font-bold text-brand-600">Open client →</Link>
              : closed ? <div className="text-sm text-slate-400">—</div>
              : canLog ? <button className="text-sm font-bold text-brand-600" onClick={() => { const cid = crm.convertLead(l.id); router.push(`/crm/clients/${cid}`); }}>Convert to client →</button>
              : <div className="text-sm text-slate-400">Created on conversion</div>}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card title="Log a call or chat" className="lg:col-span-2">
          {!canLog ? (
            <div className="text-[13px] text-slate-500">You can view this lead. Adding calls and chats needs “Add &amp; edit” access.</div>
          ) : closed ? (
            <div className="text-[13px] text-slate-500">This lead is {LEAD_STATUS[l.status].label.toLowerCase()}. <button className="font-semibold text-brand-600" onClick={() => crm.updateLead(l.id, { status: "follow_up", nextFollowUpAt: `${addDays(crm.today, 1)}T11:00` })}>Re-open</button></div>
          ) : (
            <div className="space-y-3">
              <div className="text-xs font-semibold text-brand-700">{ordinal(logs.length + 1)} · Agent: {nameOf(me)} (auto) · {fmtDt(crm.nowDt, crm.today)}</div>
              <div className="grid grid-cols-2 gap-2">
                {(["Call", "Chat"] as const).map((c) => (
                  <button key={c} onClick={() => setF({ channel: c })}
                    className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-[13px] font-semibold ring-1 ${f.channel === c ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-100"}`}>
                    {c === "Call" ? <Phone size={14} /> : <MessageCircle size={14} />} {c}
                  </button>
                ))}
              </div>
              <Field label="Client response *"><Textarea rows={3} value={f.response} placeholder="What did the client say?" onChange={(e) => setF({ response: e.target.value })} /></Field>
              <Field label="Lead status">
                <Select value={f.status} onChange={(e) => setF({ status: e.target.value as LeadStatus })}
                  options={(["contacted", "follow_up", "converted", "lost"] as LeadStatus[]).map((s) => ({ value: s, label: LEAD_STATUS[s].label }))} />
              </Field>
              {needsNext && (
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Next follow-up"><Input type="date" min={crm.today} value={f.nextDate} onChange={(e) => setF({ nextDate: e.target.value })} /></Field>
                  <Field label="Time"><Input type="time" value={f.nextTime} onChange={(e) => setF({ nextTime: e.target.value })} /></Field>
                </div>
              )}
              <Button className="w-full" disabled={!f.response.trim() || (needsNext && !f.nextDate)} onClick={submit}>
                <Check size={15} /> Save {ordinal(logs.length + 1).toLowerCase()}
              </Button>
              {f.status === "converted" && <p className="flex items-center gap-1 text-xs text-emerald-700"><UserCheck size={12} /> A client profile is created automatically.</p>}
              {f.status === "lost" && <p className="flex items-center gap-1 text-xs text-slate-500"><XCircle size={12} /> Reminders stop for lost leads.</p>}
            </div>
          )}
        </Card>

        <Card title={`Contact history (${logs.length})`} className="lg:col-span-3">
          {logs.length === 0 ? <Empty>Not contacted yet – log the 1st contact</Empty> : (
            <ol className="relative ml-2 border-l-2 border-navy-100">
              {logs.map((x, i) => (
                <li key={x.id} className="relative mb-5 pl-6 last:mb-0">
                  <span className={`absolute -left-[9px] top-0.5 grid h-4 w-4 place-items-center rounded-full ring-4 ring-white ${i === logs.length - 1 ? "bg-brand-500" : "bg-navy-200"}`} />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-bold text-navy-900">{ordinal(i + 1)}</span>
                    <Badge color={x.channel === "Call" ? "navy" : "brand"}>{x.channel}</Badge>
                    <span className="text-xs text-slate-500">{fmtDt(x.at, crm.today)}</span>
                  </div>
                  <p className="mt-1 text-[13px] text-navy-800">{x.response}</p>
                  <div className="text-xs text-slate-400">Agent: {nameOf(x.agentId)} (auto)</div>
                </li>
              )).reverse()}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
