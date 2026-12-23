"use client";

import Link from "next/link";
import { use, useState } from "react";
import { ArrowLeft, ArrowRight, Forward, Lock, Send, CheckCircle2, XCircle, Loader2, MessagesSquare } from "lucide-react";
import { useRequests } from "@/components/requests-store";
import { useActor, PersonSelect } from "@/components/crm/common";
import { AttachPicker, AttachmentList, RequestStatusBadge, useRequestPeople } from "@/components/requests/common";
import { Avatar } from "@/components/hr/common";
import { Button, Field, Loading, Modal, Textarea } from "@/components/forms";
import { Badge, Card, Empty } from "@/components/ui";
import { useRole } from "@/components/role-context";
import { isActive, REQUEST_STATUS, type Attachment, type RequestStatus } from "@/lib/request-types";
import { fmtDt } from "@/lib/dates";

const ACTIONS: { s: RequestStatus; label: string; icon: typeof Loader2; variant: "secondary" | "primary" | "danger" }[] = [
  { s: "working", label: "Working in process", icon: Loader2, variant: "secondary" },
  { s: "discussion", label: "Discussion in process", icon: MessagesSquare, variant: "secondary" },
  { s: "resolved", label: "Resolved", icon: CheckCircle2, variant: "primary" },
  { s: "closed", label: "Close", icon: XCircle, variant: "danger" },
];

export default function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const rq = useRequests();
  const { now } = useRole();
  const { me, nameOf, inScope, can, scope } = useActor();
  const people = useRequestPeople();
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [fwd, setFwd] = useState<{ to: string; note: string; tried: boolean } | null>(null);
  const [confirm, setConfirm] = useState<RequestStatus | null>(null);
  const [note, setNote] = useState("");

  if (!rq || !now) return <Loading />;
  const r = rq.get(id);
  if (!r) return <Card><Empty>Request not found. <Link href="/requests" className="text-brand-600">Back</Link></Empty></Card>;
  if (!inScope("requests", r.people)) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />This request is between other people.</div></Card>;

  const today = now.toISOString().slice(0, 10);
  const active = isActive(r.status);
  const owner = scope("requests") === "all" && can("requests", 3);
  /** The person holding it decides; the owner (Super Admin) can step in. */
  const canAct = active && (r.holderId === me || owner);
  const canReply = active && (r.people.includes(me) || owner);

  const send = () => {
    if (!text.trim() && !files.length) return;
    rq.reply(r.id, me, text.trim() || "(files)", files);
    setText(""); setFiles([]);
  };

  return (
    <>
      <Link href="/requests" className="mb-3 flex w-fit items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900 print:hidden"><ArrowLeft size={13} /> Requests & Approvals</Link>

      <div className="mb-4 rounded-2xl border border-navy-100/70 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-400">{r.id.split("_")[0]}</span>
          <RequestStatusBadge s={r.status} />
          <Badge color="navy">{r.category}</Badge>
          {r.holderId === me && active && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">Your turn</span>}
        </div>
        <h1 className="mt-1.5 text-lg font-bold text-navy-900">{r.subject}</h1>
        {r.details && <p className="mt-1 whitespace-pre-line text-[13px] text-navy-800">{r.details}</p>}
        <AttachmentList files={r.attachments} />
        <div className="mt-4 grid gap-3 border-t border-navy-50 pt-4 sm:grid-cols-3">
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Sent by</div>
            <div className="text-sm font-bold text-navy-900">{nameOf(r.createdById)}</div>
            <div className="text-xs text-slate-500">{fmtDt(r.createdAt, today)}</div>
          </div>
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Now with</div>
            <div className="text-sm font-bold text-navy-900">{nameOf(r.holderId)}</div>
            <div className="text-xs text-slate-500">{REQUEST_STATUS[r.status].hint}</div>
          </div>
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Path</div>
            <div className="flex flex-wrap items-center gap-1 text-xs text-navy-800">
              {pathOf(r).map((p, i) => (
                <span key={i} className="flex items-center gap-1">{i > 0 && <ArrowRight size={11} className="text-slate-400" />}{nameOf(p).split(" ")[0]}</span>
              ))}
            </div>
          </div>
        </div>

        {canAct && (
          <div className="mt-4 border-t border-navy-50 pt-4 print:hidden">
            <div className="mb-2 text-xs font-semibold text-navy-700/60">Update this request</div>
            <div className="flex flex-wrap gap-2">
              {ACTIONS.filter((a) => a.s !== r.status).map((a) => (
                <Button key={a.s} size="sm" variant={a.variant} onClick={() => { setNote(""); setConfirm(a.s); }}><a.icon size={13} /> {a.label}</Button>
              ))}
              <Button size="sm" variant="navy" onClick={() => setFwd({ to: "", note: "", tried: false })}><Forward size={13} /> Forward</Button>
            </div>
          </div>
        )}
        {!active && owner && (
          <div className="mt-4 border-t border-navy-50 pt-4 print:hidden">
            <Button size="sm" variant="secondary" onClick={() => rq.setStatus(r.id, me, "discussion", "Re-opened")}>Re-open</Button>
          </div>
        )}
      </div>

      <Card title={`Discussion (${r.messages.length})`}>
        {r.messages.length === 0 && <div className="mb-3 text-[13px] text-slate-400">No messages yet.</div>}
        <ol className="space-y-3">
          {r.messages.map((m) => m.kind === "message" ? (
            <li key={m.id} className={`flex gap-2.5 ${m.byId === me ? "flex-row-reverse" : ""}`}>
              <Avatar name={nameOf(m.byId)} size={30} />
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${m.byId === me ? "bg-brand-50 ring-1 ring-brand-100" : "bg-navy-50/70"}`}>
                <div className="text-[11px] text-slate-500"><b className="text-navy-900">{nameOf(m.byId)}</b> · {fmtDt(m.at, today)}</div>
                {m.text !== "(files)" && <p className="mt-0.5 whitespace-pre-line text-[13px] text-navy-800">{m.text}</p>}
                <AttachmentList files={m.attachments} />
              </div>
            </li>
          ) : (
            <li key={m.id} className="mx-auto max-w-xl rounded-xl bg-white px-3 py-2 text-center text-xs text-slate-600 ring-1 ring-navy-100">
              {m.kind === "forward"
                ? <><b className="text-navy-900">{nameOf(m.byId)}</b> forwarded to <b className="text-navy-900">{nameOf(m.toId!)}</b></>
                : <><b className="text-navy-900">{nameOf(m.byId)}</b> marked it <b className="text-navy-900">{REQUEST_STATUS[m.status!].label}</b></>}
              {" · "}{fmtDt(m.at, today)}
              {m.text && <div className="mt-0.5 text-[13px] text-navy-800">“{m.text}”</div>}
            </li>
          ))}
        </ol>

        {canReply ? (
          <div className="mt-4 border-t border-navy-50 pt-4 print:hidden">
            <Textarea rows={3} value={text} placeholder="Write a message…" onChange={(e) => setText(e.target.value)} />
            <div className="mt-2 flex items-start justify-between gap-2">
              <AttachPicker files={files} onChange={setFiles} />
              <Button disabled={!text.trim() && !files.length} onClick={send}><Send size={14} /> Send</Button>
            </div>
          </div>
        ) : !active ? (
          <div className="mt-4 rounded-xl bg-navy-50/60 px-3 py-2 text-xs text-slate-500">This request is {REQUEST_STATUS[r.status].label.toLowerCase()}.</div>
        ) : null}
      </Card>

      {confirm && (
        <Modal title={REQUEST_STATUS[confirm].label} onClose={() => setConfirm(null)} footer={<>
          <Button variant="secondary" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant={confirm === "closed" ? "danger" : "primary"} disabled={(confirm === "closed" || confirm === "resolved") && !note.trim()}
            onClick={() => { rq.setStatus(r.id, me, confirm, note.trim()); setConfirm(null); }}>Save</Button>
        </>}>
          <Field label={confirm === "closed" ? "Why is it being closed? *" : confirm === "resolved" ? "What was done? *" : "Comment (optional)"}>
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="mt-2 text-xs text-slate-500">{nameOf(r.createdById)} will be notified.</p>
        </Modal>
      )}

      {fwd && (
        <Modal title="Forward request" onClose={() => setFwd(null)} footer={<>
          <Button variant="secondary" onClick={() => setFwd(null)}>Cancel</Button>
          <Button onClick={() => { if (!fwd.to) { setFwd({ ...fwd, tried: true }); return; } rq.forward(r.id, me, fwd.to, fwd.note.trim()); setFwd(null); }}><Forward size={14} /> Forward</Button>
        </>}>
          <div className="space-y-3">
            <Field label="Forward to *" error={fwd.tried && !fwd.to ? "Choose a person" : ""}>
              <PersonSelect value={fwd.to} onChange={(v) => setFwd({ ...fwd, to: v })} people={people.filter((p) => p.id !== r.holderId)} allLabel="Choose a person…" />
            </Field>
            <Field label="Your comment" hint="e.g. Checked and recommended. Please approve.">
              <Textarea rows={3} value={fwd.note} onChange={(e) => setFwd({ ...fwd, note: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </>
  );
}

function pathOf(r: { createdById: string; sentToId: string; messages: { kind: string; toId?: string }[] }): string[] {
  return [r.createdById, r.sentToId, ...r.messages.filter((m) => m.kind === "forward").map((m) => m.toId!)];
}
