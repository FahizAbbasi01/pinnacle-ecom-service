"use client";

import { useRole } from "@/components/role-context";
import { useQueryAction } from "@/components/quick-actions";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AlarmClock, ChevronRight, Plus, Settings2, Shuffle } from "lucide-react";
import { useCRM } from "@/components/crm-store";
import { useOffice } from "@/components/office-store";
import { useActor, Pills, PersonSelect, SearchInput, PHONE_RE, formatPhone } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { LEAD_SOURCES, LEAD_STATUS, type LeadStatus } from "@/lib/crm-types";
import type { LeadSource } from "@/lib/types";
import { fmtDt, parseDt } from "@/lib/dates";
import { Target, TrendingUp, CalendarClock } from "lucide-react";

type View = "all" | "due" | "overdue" | LeadStatus;


export default function LeadsPage() {
  const crm = useCRM();
  const { isOwner, viewingAs } = useRole();
  const [dupAsk, setDupAsk] = useState(false);
  const office = useOffice();
  /** "Interested in" choices come from the Service Charges list, so new services appear here automatically. */
  const SERVICES = [...(office?.services.map((x) => x.name) ?? []), "Other"];
  const { me, nameOf, employees, can, scope, inScope, myDept } = useActor();
  const own = scope("crm/leads") === "own";
  const canAdd = can("crm/leads", 2);
  const isFull = can("crm/leads", 3);
  const router = useRouter();
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const [source, setSource] = useState("");
  const [agent, setAgent] = useState("");
  const [adding, setAdding] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [draft, setDraft] = useState({ clientName: "", phone: "", businessName: "", city: "Lahore", source: "Manual" as LeadSource, sourceNote: "", interest: "", interestNote: "", agentId: "", note: "" });
  const [tried, setTried] = useState(false);
  useQueryAction("new", () => { if (canAdd) { setTried(false); setAdding(true); } });

  const endOfToday = crm ? `${crm.today}T23:59` : "";
  const base = useMemo(() => (crm ? crm.leads.filter((l) => inScope("crm/leads", [l.agentId])) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [crm, me, own, myDept]);
  // A lead is tracked for follow-up only once a next follow-up has been scheduled and it is still open.
  const tracked = (l: (typeof base)[number]) => !!l.nextFollowUpAt && l.status !== "converted" && l.status !== "lost";
  const isOverdue = (l: (typeof base)[number]) => tracked(l) && parseDt(l.nextFollowUpAt!) < crm!.now;
  const isDueToday = (l: (typeof base)[number]) => tracked(l) && !isOverdue(l) && l.nextFollowUpAt! <= endOfToday;

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return base
      .filter((l) =>
        (view === "all" || (view === "due" ? isDueToday(l) : view === "overdue" ? isOverdue(l) : l.status === view)) &&
        (!source || l.source === source) &&
        (!agent || l.agentId === agent) &&
        (!s || [l.clientName, l.businessName, l.phone, l.interest].some((v) => v.toLowerCase().includes(s))))
      .sort((a, b) => (view === "due" || view === "overdue" ? (a.nextFollowUpAt ?? "").localeCompare(b.nextFollowUpAt ?? "") : b.createdAt.localeCompare(a.createdAt)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, q, view, source, agent, endOfToday]);

  if (!crm) return <Loading />;

  const sales = employees.filter((e) => e.department === "Sales").map((e) => ({ id: e.id, name: e.name }));
  const count = (s: LeadStatus) => base.filter((l) => l.status === s).length;
  const due = base.filter(isDueToday);
  const overdue = base.filter(isOverdue).length;
  const conv = base.length ? Math.round((count("converted") / base.length) * 100) : 0;
  const errs = {
    clientName: !draft.clientName.trim() ? "Client name is required" : "",
    phone: !PHONE_RE.test(draft.phone) ? "Use format 0300-1234567" : crm.leadByPhone(draft.phone) ? `This number already exists (${crm.leadByPhone(draft.phone)?.clientName}).` : "",
    interest: !draft.interest ? "Pick a service" : "",
  };

  const save = () => {
    setTried(true);
    if (errs.clientName || errs.phone || errs.interest) return;
    const id = crm.addLead({
      clientName: draft.clientName.trim(), phone: draft.phone, businessName: draft.businessName.trim(), city: draft.city.trim(),
      source: draft.source, sourceNote: draft.sourceNote.trim(), interest: draft.interest, interestNote: draft.interestNote.trim() || undefined,
      agentId: own ? me : draft.agentId || undefined,
    }, me);
    if (!id) return; // the number already exists (the error is shown on the form)
    setAdding(false);
    router.push(`/crm/leads/${id}`);
  };

  return (
    <>
      <PageHeader
        title={own ? "My Leads" : "Leads"}
        subtitle={own ? "Your assigned leads and follow-ups" : "Every lead with its contact history and next follow-up"}
        right={
          <div className="flex gap-2">
            {isFull && scope("crm/leads") === "all" && <Button variant="secondary" onClick={() => setRulesOpen(true)}><Settings2 size={14} /> <span className="hidden sm:inline">Assignment rules</span></Button>}
            {isOwner && !viewingAs && crm.repeatedLeadIds.length > 0 && <Button variant="secondary" onClick={() => setDupAsk(true)}><span className="hidden sm:inline">Remove repeated numbers</span><span className="sm:hidden">Repeats</span> ({crm.repeatedLeadIds.length})</Button>}
            {canAdd && <Button onClick={() => { setTried(false); setAdding(true); }}><Plus size={15} /> Add lead</Button>}
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat color="violet" label="Follow-ups due today" value={String(due.length)} icon={CalendarClock} hint={overdue ? `${overdue} overdue` : "All on time"} tone={overdue ? "bad" : "good"} />
        <Stat color="sky" label="Open leads" value={String(count("new") + count("contacted") + count("follow_up"))} icon={Target} hint={`${count("new")} not contacted yet`} tone={count("new") ? "warn" : "default"} />
        <Stat label="Converted" value={String(count("converted"))} icon={TrendingUp} hint={`${conv}% conversion`} tone="good" />
        <Stat color="slate" label="Lost" value={String(count("lost"))} hint={`of ${base.length} leads`} />
      </div>

      <div className="mb-3">
        <Pills<View>
          value={view}
          onChange={setView}
          items={[
            { id: "all", label: "All", count: base.length },
            { id: "due", label: "Due", count: due.length },
            { id: "overdue", label: "Overdue", count: overdue },
            ...(["new", "contacted", "follow_up", "converted", "lost"] as LeadStatus[]).map((s) => ({ id: s, label: LEAD_STATUS[s].label, count: count(s) })),
          ]}
        />
      </div>

      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
          <SearchInput value={q} onChange={setQ} placeholder="Search client, business, phone, service" />
          <Select value={source} onChange={(e) => setSource(e.target.value)} options={[{ value: "", label: "All sources" }, ...LEAD_SOURCES]} className="!w-auto flex-1 sm:!w-40 sm:flex-none" />
          {!own && <PersonSelect value={agent} onChange={setAgent} people={sales} allLabel="All agents" className="!w-auto flex-1 sm:!w-44 sm:flex-none" />}
        </div>
        {rows.length === 0 ? <Empty>No leads here</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((l) => {
              const contacts = crm.followUps.filter((f) => f.leadId === l.id).length;
              const next = l.nextFollowUpAt;
              const late = next && parseDt(next) < crm.now && l.status !== "converted" && l.status !== "lost";
              return (
                <li key={l.id}>
                  <Link href={`/crm/leads/${l.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-navy-50/50 active:bg-navy-50 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-semibold text-navy-900">{l.businessName || l.clientName}</span>
                        <Badge color={LEAD_STATUS[l.status].color}>{LEAD_STATUS[l.status].label}</Badge>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-500">
                        {l.clientName} · {l.interest}{l.interestNote ? ` – ${l.interestNote}` : ""} · {l.source}
                        {!own && ` · ${nameOf(l.agentId)}`}
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      {next ? (
                        <div className={`flex items-center justify-end gap-1 font-semibold ${late ? "text-rose-600" : next.startsWith(crm.today) ? "text-brand-700" : "text-slate-500"}`}>
                          <AlarmClock size={12} /> {fmtDt(next, crm.today)}
                        </div>
                      ) : <div className="text-slate-400">No follow-up set</div>}
                      <div className="text-slate-400">{contacts === 0 ? "Not contacted" : `${contacts} contact${contacts > 1 ? "s" : ""}`}</div>
                    </div>
                    <ChevronRight size={18} className="hidden shrink-0 text-slate-300 sm:block" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {adding && (
        <Modal wide title="Add lead" onClose={() => setAdding(false)} footer={<>
          <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
          <Button onClick={save}>Save lead</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Client name *" error={tried ? errs.clientName : ""}><Input value={draft.clientName} onChange={(e) => setDraft({ ...draft, clientName: e.target.value })} /></Field>
            <Field label="Client # *" error={tried ? errs.phone : ""}><Input inputMode="tel" placeholder="0300-1234567" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: formatPhone(e.target.value) })} /></Field>
            <Field label="Business name"><Input value={draft.businessName} onChange={(e) => setDraft({ ...draft, businessName: e.target.value })} /></Field>
            <Field label="City"><Input value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} /></Field>
            <Field label="Lead from"><Select value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value as LeadSource })} options={LEAD_SOURCES} /></Field>
            <Field label="Source detail" hint="e.g. Facebook ad, referral, walk-in"><Input value={draft.sourceNote} onChange={(e) => setDraft({ ...draft, sourceNote: e.target.value })} /></Field>
            <Field label="Interested in *" error={tried ? errs.interest : ""}><Select value={draft.interest} onChange={(e) => setDraft({ ...draft, interest: e.target.value })} options={[{ value: "", label: "Choose a service…" }, ...SERVICES]} /></Field>
            {!own && (
              <Field label="Assign to" hint={crm.autoAssign.enabled ? "Leave on Auto to use round-robin" : undefined}>
                <PersonSelect value={draft.agentId} onChange={(v) => setDraft({ ...draft, agentId: v })} people={sales} allLabel={crm.autoAssign.enabled ? "Auto (round-robin)" : `Me (${nameOf(me)})`} />
              </Field>
            )}
            <Field label="What exactly is the customer interested in?" className="sm:col-span-2" hint="So the person who gets this lead knows the details before calling">
              <Textarea rows={3} value={draft.interestNote} placeholder="e.g. Wants a Daraz store for ladies shoes, around 40 products. Budget about Rs 50,000. Call after 4 PM."
                onChange={(e) => setDraft({ ...draft, interestNote: e.target.value })} />
            </Field>
          </div>
          <p className="mt-3 text-xs text-slate-500">A first-contact reminder is set for today. Log each call or chat on the lead page.</p>
        </Modal>
      )}

      {rulesOpen && (
        <Modal title="Lead assignment rules" onClose={() => setRulesOpen(false)} footer={<Button onClick={() => setRulesOpen(false)}>Done</Button>}>
          <label className="flex items-center gap-3 rounded-xl bg-navy-50/60 p-3">
            <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={crm.autoAssign.enabled}
              onChange={(e) => crm.setAutoAssign({ ...crm.autoAssign, enabled: e.target.checked })} />
            <div>
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-navy-900"><Shuffle size={14} /> Auto-assign new leads</div>
              <div className="text-xs text-slate-500">New leads go to the next agent in turn (round-robin) unless someone is picked.</div>
            </div>
          </label>
          <div className="mt-4 text-xs font-semibold text-navy-700/70">Agents in the rotation</div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {sales.map((a) => (
              <label key={a.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] ring-1 ring-navy-100">
                <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={crm.autoAssign.agentIds.includes(a.id)}
                  onChange={(e) => crm.setAutoAssign({
                    ...crm.autoAssign, nextIndex: 0,
                    agentIds: e.target.checked ? [...crm.autoAssign.agentIds, a.id] : crm.autoAssign.agentIds.filter((x) => x !== a.id),
                  })} />
                {a.name}
              </label>
            ))}
          </div>
          <div className="mt-4 text-xs text-slate-500">Lead sources: {LEAD_SOURCES.join(", ")}.</div>
        </Modal>
      )}
      {dupAsk && (
        <Modal title="Remove repeated numbers?" onClose={() => setDupAsk(false)} footer={<>
          <Button variant="secondary" onClick={() => setDupAsk(false)}>Cancel</Button>
          <Button variant="danger" onClick={() => { crm.deleteLeads(crm.repeatedLeadIds, me); setDupAsk(false); }}>Move {crm.repeatedLeadIds.length} to Trash</Button>
        </>}>
          <p className="text-[13px] text-slate-600"><b>{crm.repeatedLeadIds.length}</b> leads repeat a number that another lead already has. For each number, the lead that has moved on (or the oldest one) is kept. The repeats go to Trash for 2 days, so you can restore any of them from Settings → Trash. Please press <b>Back up now</b> on the Backups page first.</p>
        </Modal>
      )}
    </>
  );
}
