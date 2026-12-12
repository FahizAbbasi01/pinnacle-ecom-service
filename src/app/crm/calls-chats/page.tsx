"use client";

import { useQueryAction } from "@/components/quick-actions";
import { useMemo, useState } from "react";
import { PhoneIncoming, PhoneOutgoing, MessageCircle, Mail, Globe, Plus, Download } from "lucide-react";
import { useCRM } from "@/components/crm-store";
import { useActor, Pills, PersonSelect, SearchInput, downloadCsv, formatPhone } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select, Textarea, Tabs } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import type { ChatChannel } from "@/lib/crm-types";
import { fmtDt, dt } from "@/lib/dates";

type Tab = "calls" | "chats" | "extensions";
const CHANNELS: ChatChannel[] = ["WhatsApp", "Web chat", "Email"];
const CH_ICON = { WhatsApp: MessageCircle, "Web chat": Globe, Email: Mail };

export default function CallsChatsPage() {
  const crm = useCRM();
  const { me, isSA, nameOf, employees, can, scope, inScope } = useActor();
  const own = scope("crm/calls-chats") === "own";
  const canAdd = can("crm/calls-chats", 2);
  const isFull = can("crm/calls-chats", 3);
  const [tab, setTab] = useState<Tab>("calls");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const [agent, setAgent] = useState("");
  const [range, setRange] = useState<"today" | "7d" | "all">("7d");
  const [adding, setAdding] = useState(false);
  useQueryAction("new", () => { if (can("crm/calls-chats", 2)) setAdding(true); });
  const [f, setF] = useState({ clientName: "", phone: "", purpose: "", type: "Outgoing" as "Incoming" | "Outgoing", channel: "WhatsApp" as ChatChannel, description: "", at: "" });

  const since = useMemo(() => {
    if (!crm) return "";
    if (range === "all") return "";
    if (range === "today") return crm.today;
    const d = new Date(crm.now); d.setDate(d.getDate() - 6);
    return dt(d).slice(0, 10);
  }, [crm, range]);

  const match = (x: { clientName: string; phone: string; purpose: string; description: string; agentId: string; at: string }) => {
    const s = q.trim().toLowerCase();
    return inScope("crm/calls-chats", [x.agentId]) && (!agent || x.agentId === agent) && (!since || x.at >= since) &&
      (!s || [x.clientName, x.phone, x.purpose, x.description].some((v) => v.toLowerCase().includes(s)));
  };

  if (!crm) return <Loading />;
  const calls = crm.calls.filter((c) => match(c) && (kind === "all" || c.type === kind)).sort((a, b) => b.at.localeCompare(a.at));
  const chats = crm.chats.filter((c) => match(c) && (kind === "all" || c.channel === kind)).sort((a, b) => b.at.localeCompare(a.at));
  const people = employees.map((e) => ({ id: e.id, name: e.name }));
  const myExt = crm.extensions[me] ?? "—";
  const contacts = Array.from(new Map([...crm.clients.map((c) => [`${c.name} (${c.businessName})`, c.phone]), ...crm.leads.map((l) => [`${l.clientName} (${l.businessName})`, l.phone])] as [string, string][]).entries());

  const open = () => { setF({ clientName: "", phone: "", purpose: "", type: "Outgoing", channel: "WhatsApp", description: "", at: crm.nowDt }); setAdding(true); };
  const valid = f.clientName.trim() && f.purpose.trim() && f.phone.length >= 11;
  const save = () => {
    if (!valid) return;
    const base = { clientName: f.clientName.trim(), phone: f.phone, at: f.at || crm.nowDt, purpose: f.purpose.trim(), description: f.description.trim(), agentId: me };
    if (tab === "chats") crm.addChat({ ...base, channel: f.channel });
    else crm.addCall({ ...base, type: f.type, extension: myExt });
    setAdding(false);
  };

  return (
    <>
      <PageHeader
        title={own ? "My Calls & Chats" : "Call & Chat Records"}
        subtitle={own ? `Your extension: ${myExt}` : "Every client call and chat, with the agent recorded automatically"}
        right={tab !== "extensions" && (
          <div className="flex gap-2">
            {isFull && <Button variant="secondary" className="hidden sm:inline-flex" onClick={() =>
              tab === "calls"
                ? downloadCsv(`calls-${crm.today}.csv`, ["Client Name", "Contact no", "Date/Time", "Purpose", "Type", "Extension no", "Call Description", "Caller Agent"], calls.map((c) => [c.clientName, c.phone, c.at.replace("T", " "), c.purpose, c.type, c.extension, c.description, nameOf(c.agentId)]))
                : downloadCsv(`chats-${crm.today}.csv`, ["Client Name", "Contact no", "Date/Time", "Purpose", "Channel", "Chat Description", "Agent"], chats.map((c) => [c.clientName, c.phone, c.at.replace("T", " "), c.purpose, c.channel, c.description, nameOf(c.agentId)]))
            }><Download size={14} /> Export</Button>}
            {canAdd && <Button onClick={open}><Plus size={15} /> Log {tab === "calls" ? "call" : "chat"}</Button>}
          </div>
        )}
      />

      <Tabs<Tab> value={tab} onChange={(t) => { setTab(t); setKind("all"); }} tabs={[
        { id: "calls", label: `Calls` },
        { id: "chats", label: `Chats` },
        ...(isSA ? [{ id: "extensions" as Tab, label: "Extensions" }] : []),
      ]} />

      {tab === "extensions" ? (
        <Card title="Desk phone extensions">
          <p className="mb-3 text-xs text-slate-500">Each call logged by an employee is stamped with their extension.</p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {employees.map((e) => (
              <li key={e.id} className="flex items-center gap-3 rounded-xl px-3 py-2 ring-1 ring-navy-100">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold text-navy-900">{e.name}</div>
                  <div className="text-xs text-slate-500">{e.department}</div>
                </div>
                <Input className="!w-20 text-center" inputMode="numeric" placeholder="—" value={crm.extensions[e.id] ?? ""} onChange={(ev) => crm.setExtension(e.id, ev.target.value.replace(/\D/g, "").slice(0, 4))} />
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Pills value={kind} onChange={setKind} items={tab === "calls"
              ? [{ id: "all", label: "All", count: calls.length }, { id: "Incoming", label: "Incoming" }, { id: "Outgoing", label: "Outgoing" }]
              : [{ id: "all", label: "All", count: chats.length }, ...CHANNELS.map((c) => ({ id: c, label: c }))]} />
          </div>
          <Card bodyClass="p-0">
            <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
              <SearchInput value={q} onChange={setQ} placeholder="Search client, number, purpose, notes" />
              <Select value={range} onChange={(e) => setRange(e.target.value as typeof range)} options={[{ value: "today", label: "Today" }, { value: "7d", label: "Last 7 days" }, { value: "all", label: "All time" }]} className="!w-auto flex-1 sm:!w-36 sm:flex-none" />
              {!own && <PersonSelect value={agent} onChange={setAgent} people={people} allLabel="All agents" className="!w-auto flex-1 sm:!w-44 sm:flex-none" />}
            </div>
            {tab === "calls" ? (
              calls.length === 0 ? <Empty>No calls</Empty> : (
                <ul className="divide-y divide-navy-50">
                  {calls.map((c) => {
                    const Icon = c.type === "Incoming" ? PhoneIncoming : PhoneOutgoing;
                    return (
                      <li key={c.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                        <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full ${c.type === "Incoming" ? "bg-brand-50 text-brand-600" : "bg-navy-50 text-navy-600"}`}><Icon size={16} /></span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-semibold text-navy-900">{c.clientName}</span>
                            <Badge color={c.type === "Incoming" ? "brand" : "navy"}>{c.type}</Badge>
                          </div>
                          <div className="text-[13px] text-navy-800"><b className="font-semibold">{c.purpose}</b> – {c.description}</div>
                          <div className="tabular text-xs text-slate-400">{c.phone} · Ext {c.extension} · {nameOf(c.agentId)} (auto)</div>
                        </div>
                        <div className="shrink-0 text-right text-xs text-slate-500">{fmtDt(c.at, crm.today)}</div>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : chats.length === 0 ? <Empty>No chats</Empty> : (
              <ul className="divide-y divide-navy-50">
                {chats.map((c) => {
                  const Icon = CH_ICON[c.channel];
                  return (
                    <li key={c.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600"><Icon size={16} /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-semibold text-navy-900">{c.clientName}</span>
                          <Badge color="brand">{c.channel}</Badge>
                        </div>
                        <div className="text-[13px] text-navy-800"><b className="font-semibold">{c.purpose}</b> – {c.description}</div>
                        <div className="tabular text-xs text-slate-400">{c.phone} · {nameOf(c.agentId)} (auto)</div>
                      </div>
                      <div className="shrink-0 text-right text-xs text-slate-500">{fmtDt(c.at, crm.today)}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}

      {adding && (
        <Modal title={tab === "calls" ? "Log a call" : "Log a chat"} onClose={() => setAdding(false)} footer={<>
          <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
          <Button disabled={!valid} onClick={save}>Save</Button>
        </>}>
          <div className="space-y-3">
            <Field label="Client name *" hint="Start typing to pick an existing client or lead">
              <Input list="crm-contacts" value={f.clientName} onChange={(e) => {
                const hit = contacts.find(([n]) => n === e.target.value);
                setF({ ...f, clientName: e.target.value, phone: hit ? hit[1] : f.phone });
              }} />
              <datalist id="crm-contacts">{contacts.map(([n]) => <option key={n} value={n} />)}</datalist>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Contact no *"><Input inputMode="tel" placeholder="0300-1234567" value={f.phone} onChange={(e) => setF({ ...f, phone: formatPhone(e.target.value) })} /></Field>
              <Field label="Date / time"><Input type="datetime-local" value={f.at} max={crm.nowDt} onChange={(e) => setF({ ...f, at: e.target.value })} /></Field>
            </div>
            {tab === "calls" ? (
              <Field label="Type">
                <div className="grid grid-cols-2 gap-2">
                  {(["Incoming", "Outgoing"] as const).map((t) => (
                    <button key={t} type="button" onClick={() => setF({ ...f, type: t })}
                      className={`rounded-xl py-2 text-[13px] font-semibold ring-1 ${f.type === t ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-100"}`}>{t}</button>
                  ))}
                </div>
              </Field>
            ) : (
              <Field label="Channel"><Select value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value as ChatChannel })} options={CHANNELS} /></Field>
            )}
            <Field label="Purpose *"><Input value={f.purpose} placeholder="e.g. Quotation follow-up" onChange={(e) => setF({ ...f, purpose: e.target.value })} /></Field>
            <Field label={tab === "calls" ? "Call description" : "Chat description"}><Textarea rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
            <p className="text-xs text-slate-500">Agent: {nameOf(me)} (auto){tab === "calls" ? ` · Extension ${myExt}` : ""}</p>
          </div>
        </Modal>
      )}
    </>
  );
}
