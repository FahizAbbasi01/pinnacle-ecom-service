"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Inbox, Loader2, MessagesSquare, Paperclip, Plus, Send, CheckCircle2, ArrowRight } from "lucide-react";
import { useRequests } from "@/components/requests-store";
import { useActor, Pills, PersonSelect, SearchInput } from "@/components/crm/common";
import { AttachPicker, RequestStatusBadge, useRequestPeople } from "@/components/requests/common";
import { useQueryAction } from "@/components/quick-actions";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { isActive, REQUEST_CATEGORIES, REQUEST_STATUS, type Attachment, type InternalRequest, type RequestStatus } from "@/lib/request-types";
import { fmtDt } from "@/lib/dates";
import { useRole } from "@/components/role-context";

type View = "mine" | "sent" | "active" | "all";

export default function RequestsPage() {
  const rq = useRequests();
  const { now } = useRole();
  const { me, nameOf, inScope, scope } = useActor();
  const seesAll = scope("requests") === "all";
  const people = useRequestPeople().filter((p) => p.id !== me);
  const router = useRouter();
  const [view, setView] = useState<View | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [who, setWho] = useState("");
  const [cat, setCat] = useState("");
  const [adding, setAdding] = useState(false);
  const [tried, setTried] = useState(false);
  const [d, setD] = useState<{ holderId: string; category: string; subject: string; details: string; attachments: Attachment[] }>({ holderId: "", category: "", subject: "", details: "", attachments: [] });
  const open = () => { setTried(false); setD({ holderId: "", category: "", subject: "", details: "", attachments: [] }); setAdding(true); };
  useQueryAction("new", open);
  useQueryAction("view", (v) => setView(v as View));

  const base = useMemo(() => (rq ? rq.requests.filter((r) => inScope("requests", r.people)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rq, me]);
  const mine = base.filter((r) => r.holderId === me && isActive(r.status));
  const sent = base.filter((r) => r.createdById === me);
  const active = base.filter((r) => isActive(r.status));
  const v: View = view ?? (mine.length ? "mine" : seesAll ? "active" : "sent");

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const src = v === "mine" ? mine : v === "sent" ? sent : v === "active" ? active : base;
    return src
      .filter((r) => (!status || r.status === status) && (!cat || r.category === cat) && (!who || r.createdById === who || r.holderId === who) &&
        (!s || [r.id, r.subject, r.details, nameOf(r.createdById), nameOf(r.holderId)].some((x) => x.toLowerCase().includes(s))))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, v, q, status, who, cat]);

  if (!rq || !now) return <Loading />;
  const today = fmtToday(now);
  const errs = { holderId: !d.holderId ? "Choose who to send it to" : "", category: !d.category ? "Choose a category" : "", subject: !d.subject.trim() ? "Write what the request is about" : "" };
  const save = () => {
    setTried(true);
    if (errs.holderId || errs.category || errs.subject) return;
    const id = rq.create({ holderId: d.holderId, category: d.category, subject: d.subject.trim(), details: d.details.trim(), attachments: d.attachments }, me);
    setAdding(false);
    router.push(`/requests/${id}`);
  };
  const resolvedThisWeek = base.filter((r) => r.status === "resolved" && Date.parse(r.updatedAt) > now.getTime() - 7 * 86400_000).length;

  return (
    <>
      <PageHeader
        title="Requests & Approvals"
        subtitle={seesAll ? "Internal communication: every request in the office and what was discussed" : "Internal communication: ask anyone in the office and follow it until it's done"}
        right={<Button onClick={open}><Plus size={15} /> New request</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Waiting for me" value={String(mine.length)} icon={Inbox} tone={mine.length ? "warn" : "good"} hint={mine.length ? "You need to act" : "Nothing waiting"} />
        <Stat label="Sent by me" color="indigo" value={String(sent.filter((r) => isActive(r.status)).length)} icon={Send} hint="Still in progress" />
        <Stat label={seesAll ? "Open in office" : "In progress"} color="sky" value={String(active.length)} icon={Loader2} hint={`${active.filter((r) => r.status === "discussion").length} in discussion`} />
        <Stat label="Resolved this week" value={String(resolvedThisWeek)} icon={CheckCircle2} tone="good" />
      </div>

      <div className="mb-3">
        <Pills<View> value={v} onChange={setView} items={[
          { id: "mine", label: "Waiting for me", count: mine.length },
          { id: "sent", label: "Sent by me", count: sent.length },
          { id: "active", label: seesAll ? "All open" : "Open", count: active.length },
          { id: "all", label: "All", count: base.length },
        ]} />
      </div>

      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
          <SearchInput value={q} onChange={setQ} placeholder="Search request #, subject, name" />
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="!w-auto flex-1 sm:!w-48 sm:flex-none"
            options={[{ value: "", label: "Any status" }, ...(Object.keys(REQUEST_STATUS) as RequestStatus[]).map((s) => ({ value: s, label: REQUEST_STATUS[s].label }))]} />
          <Select value={cat} onChange={(e) => setCat(e.target.value)} className="!w-auto flex-1 sm:!w-56 sm:flex-none"
            options={[{ value: "", label: "All categories" }, ...REQUEST_CATEGORIES]} />
          {seesAll && <PersonSelect value={who} onChange={setWho} people={withMe(people, me, nameOf)} allLabel="Anyone" className="!w-auto flex-1 sm:!w-48 sm:flex-none" />}
        </div>
        {rows.length === 0 ? <Empty>No requests here</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((r) => <Row key={r.id} r={r} me={me} nameOf={nameOf} today={today} />)}
          </ul>
        )}
      </Card>

      {adding && (
        <Modal wide title="New request" onClose={() => setAdding(false)} footer={<>
          <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
          <Button onClick={save}><Send size={14} /> Send request</Button>
        </>}>
          <div className="grid gap-3">
            <Field label="Send to *" error={tried ? errs.holderId : ""} hint="The person who should look at it first. They can forward it if needed.">
              <PersonSelect value={d.holderId} onChange={(x) => setD({ ...d, holderId: x })} people={people} allLabel="Choose a person…" />
            </Field>
            <Field label="Category *" error={tried ? errs.category : ""}>
              <Select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })} options={[{ value: "", label: "Choose a category…" }, ...REQUEST_CATEGORIES]} />
            </Field>
            <Field label="Subject *" error={tried ? errs.subject : ""}>
              <Input value={d.subject} placeholder="e.g. Advance salary Rs 20,000 / New laptop charger / Approval for client discount" onChange={(e) => setD({ ...d, subject: e.target.value })} />
            </Field>
            <Field label="Details">
              <Textarea rows={4} value={d.details} placeholder="Explain what you need and why." onChange={(e) => setD({ ...d, details: e.target.value })} />
            </Field>
            <AttachPicker files={d.attachments} onChange={(f) => setD({ ...d, attachments: f })} />
          </div>
        </Modal>
      )}
    </>
  );
}

function fmtToday(now: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

function withMe(people: { id: string; name: string }[], me: string, nameOf: (id: string) => string) {
  return [{ id: me, name: nameOf(me) + " (me)" }, ...people];
}

function Row({ r, me, nameOf, today }: { r: InternalRequest; me: string; nameOf: (id: string) => string; today: string }) {
  const last = [...r.messages].reverse().find((m) => m.text);
  const waiting = r.holderId === me && isActive(r.status);
  return (
    <li>
      <Link href={`/requests/${r.id}`} className={`flex items-start gap-3 px-4 py-3 hover:bg-navy-50/50 sm:px-5 ${waiting ? "bg-amber-50/40" : ""}`}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400">{r.id.split("_")[0]}</span>
            <RequestStatusBadge s={r.status} />
            <Badge color="navy">{r.category}</Badge>
            {waiting && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">Your turn</span>}
          </div>
          <div className="mt-1 truncate text-[13px] font-semibold text-navy-900">{r.subject}</div>
          <div className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
            {nameOf(r.createdById)} <ArrowRight size={11} /> <b className="font-semibold text-navy-800">{nameOf(r.holderId)}</b>
            <span>· {fmtDt(r.updatedAt, today)}</span>
          </div>
          {last && <div className="mt-0.5 truncate text-xs text-slate-400">{nameOf(last.byId)}: {last.text}</div>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-slate-400">
          <span className="flex items-center gap-1"><MessagesSquare size={12} /> {r.messages.length}</span>
          {r.attachments.length + r.messages.reduce((n, m) => n + (m.attachments?.length ?? 0), 0) > 0 && (
            <span className="flex items-center gap-1"><Paperclip size={12} /> {r.attachments.length + r.messages.reduce((n, m) => n + (m.attachments?.length ?? 0), 0)}</span>
          )}
        </div>
      </Link>
    </li>
  );
}
