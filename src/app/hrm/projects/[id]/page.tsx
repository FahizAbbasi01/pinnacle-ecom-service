"use client";

import Link from "next/link";
import { use, useState } from "react";
import { ArrowLeft, BadgeCheck, Check, CheckCircle2, Lock, Plus, Send, X } from "lucide-react";
import { useOps } from "@/components/ops-store";
import { DeleteButton } from "@/components/delete-button";
import { useRouter } from "next/navigation";
import { useActor, PersonSelect } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty, Progress } from "@/components/ui";
import { PROJECT_STATUS, type ProjectStatus } from "@/lib/ops-types";
import { fmtDate, fmtDt } from "@/lib/dates";

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const ops = useOps();
  const router = useRouter();
  const { me, isSA, isAdmin, nameOf, employees, can, inScope } = useActor();
  const [note, setNote] = useState("");
  const [prog, setProg] = useState<string>("");
  const [status, setStatus] = useState<ProjectStatus | "">("");
  const [newMs, setNewMs] = useState<{ title: string; dueDate: string } | null>(null);
  const [closeModal, setCloseModal] = useState(false);
  const [closeNote, setCloseNote] = useState("");
  const [rejectNote, setRejectNote] = useState<string | null>(null);

  if (!ops) return <Loading />;
  const p = ops.project(id);
  if (!p) return <Card><Empty>Project not found. <Link href="/hrm/projects" className="text-brand-600">Back to projects</Link></Empty></Card>;
  if (!inScope("hrm/projects", [p.officerId, ...p.teamIds, p.createdById])) {
    return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />This project is assigned to someone else.</div></Card>;
  }

  const canManage = isSA || isAdmin || can("hrm/projects", 3);
  const canUpdate = can("hrm/projects", 2) || p.officerId === me || p.teamIds.includes(me);
  const officers = employees.map((e) => ({ id: e.id, name: `${e.name} – ${e.department}` }));
  const active = p.status !== "completed";
  const progressVal = prog !== "" ? Math.min(100, Math.max(0, Number(prog))) : p.progress;
  const tone = p.status === "completed" ? "green" : p.status === "delayed" ? "red" : p.status === "at_risk" ? "amber" : "brand";

  const postUpdate = () => {
    if (!note.trim() && prog === "" && !status) return;
    ops.addProjectUpdate(p.id, me, note.trim() || `Progress updated to ${progressVal}%`, progressVal, status || undefined);
    setNote("");
    setProg("");
    setStatus("");
  };

  return (
    <>
      <Link href="/hrm/projects" className="mb-3 flex w-fit items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> Projects &amp; Tracking</Link>
      <div className="mb-3 flex justify-end"><DeleteButton what={`Project ${p.id} – ${p.name}`} onConfirm={() => { ops.deleteProject(p.id, me); router.push("/hrm/projects"); }} /></div>

      <div className="mb-4 rounded-2xl border border-navy-100/70 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-400">{p.id}</span>
              <Badge color={PROJECT_STATUS[p.status].color}>{PROJECT_STATUS[p.status].label}</Badge>
              <Badge color="navy">{p.service}</Badge>
            </div>
            <h1 className="mt-1.5 text-lg font-bold text-navy-900">{p.client} – {p.name}</h1>
            {p.description && <p className="mt-1 text-[13px] text-navy-800">{p.description}</p>}
          </div>
          {active && canUpdate && p.status !== "pending_closure" && (
            <Button size="sm" onClick={() => { setCloseNote(""); setCloseModal(true); }}>
              <CheckCircle2 size={14} /> {isSA ? "Mark completed" : "Request final closure"}
            </Button>
          )}
        </div>

        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs font-semibold text-navy-800">
            <span>Overall progress</span>
            <span className="tabular">{p.progress}%</span>
          </div>
          <Progress value={p.progress} tone={tone} />
        </div>

        <div className="mt-4 grid gap-4 border-t border-navy-50 pt-4 sm:grid-cols-3">
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Project officer</div>
            {canManage && active ? (
              <PersonSelect value={p.officerId} people={officers} className="mt-1" onChange={(v) => ops.updateProject(p.id, { officerId: v, teamIds: Array.from(new Set([v, ...p.teamIds])) })} />
            ) : (
              <div className="mt-1 text-sm font-bold text-navy-900">{nameOf(p.officerId)}</div>
            )}
          </div>
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Timeline</div>
            <div className="mt-1 text-sm font-bold text-navy-900">{fmtDate(p.startDate)} → {fmtDate(p.deadline)}</div>
            {active && p.deadline < ops.today && <div className="text-xs font-semibold text-rose-600">Past deadline</div>}
          </div>
          <div>
            <div className="text-xs font-semibold text-navy-700/60">Created by</div>
            <div className="mt-1 text-sm font-bold text-navy-900">{nameOf(p.createdById)}</div>
            <div className="text-xs text-slate-500">{fmtDt(p.createdAt, ops.today)}</div>
          </div>
        </div>
      </div>

      {p.closureReq && (
        <div className={`mb-4 rounded-2xl p-4 ring-1 ${p.closureReq.stage === "approved" ? "bg-emerald-50 ring-emerald-200" : p.closureReq.stage === "rejected" ? "bg-rose-50 ring-rose-200" : "bg-amber-50 ring-amber-200"}`}>
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-[13px] text-navy-900">Final delivery / closure request</b>
            <span className="text-xs text-slate-500">by {nameOf(p.closureReq.byId)} · {fmtDt(p.closureReq.at, ops.today)}</span>
            <Badge color={p.closureReq.stage === "approved" ? "green" : p.closureReq.stage === "rejected" ? "red" : "amber"}>
              {p.closureReq.stage === "approved" ? "Approved" : p.closureReq.stage === "rejected" ? "Returned" : "Waiting for Super Admin"}
            </Badge>
          </div>
          <p className="mt-1 text-[13px] text-navy-800">{p.closureReq.note}</p>
          {p.closureReq.rejectNote && <p className="mt-1 text-xs text-rose-700"><b>Returned note:</b> {p.closureReq.rejectNote}</p>}
          {isSA && p.closureReq.stage === "pending_sa" && (
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => ops.decideProjectClosure(p.id, true, me)}><Check size={14} /> Approve final delivery</Button>
              <Button size="sm" variant="secondary" onClick={() => setRejectNote("")}><X size={14} /> Return</Button>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-5">
        <Card
          title={`Stages / milestones (${p.milestones.filter((m) => m.done).length}/${p.milestones.length})`}
          className="lg:col-span-2"
          action={canManage && active ? { label: "Add stage", onClick: () => setNewMs({ title: "", dueDate: p.deadline }) } : undefined}
        >
          {p.milestones.length === 0 ? <Empty>No stages defined</Empty> : (
            <ul className="space-y-2.5">
              {p.milestones.map((m) => (
                <li key={m.id} className="rounded-xl bg-navy-50/50 p-3 ring-1 ring-navy-100/70">
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={m.done}
                      disabled={!active || !canUpdate}
                      onChange={() => ops.toggleMilestone(p.id, m.id, me)}
                      className="mt-0.5 h-4 w-4 accent-brand-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className={`text-[13px] font-semibold ${m.done ? "text-slate-400 line-through" : "text-navy-900"}`}>{m.title}</div>
                      <div className="text-xs text-slate-500">Due {fmtDate(m.dueDate)}</div>
                      {m.approvedById && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <BadgeCheck size={12} /> Stage approved by {nameOf(m.approvedById)}
                        </div>
                      )}
                    </div>
                    {isSA && m.done && !m.approvedById && (
                      <Button size="sm" variant="secondary" onClick={() => ops.approveMilestone(p.id, m.id, me)}>
                        <BadgeCheck size={13} /> Approve
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {active && canUpdate && (
            <div className="mt-4 border-t border-navy-50 pt-4">
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-navy-700/70">Post progress update</div>
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Progress %">
                    <Input type="number" min={0} max={100} value={prog} placeholder={String(p.progress)} onChange={(e) => setProg(e.target.value)} />
                  </Field>
                  <Field label="Status">
                    <Select value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus | "")}
                      options={[{ value: "", label: `Keep: ${PROJECT_STATUS[p.status].label}` }, { value: "on_track", label: "On track" }, { value: "at_risk", label: "At risk" }, { value: "delayed", label: "Delayed" }]} />
                  </Field>
                </div>
                <Textarea rows={2} value={note} placeholder="What was completed or blocked?" onChange={(e) => setNote(e.target.value)} />
                <Button size="sm" className="w-full" disabled={!note.trim() && prog === "" && !status} onClick={postUpdate}>
                  <Send size={13} /> Save progress
                </Button>
              </div>
            </div>
          )}
        </Card>

        <Card title={`Activity timeline (${p.updates.length + 1})`} className="lg:col-span-3">
          <ol className="relative ml-2 border-l-2 border-navy-100">
            {[...p.updates].reverse().map((u, i) => (
              <li key={i} className="relative mb-5 pl-6">
                <span className="absolute -left-[9px] top-0.5 h-4 w-4 rounded-full bg-brand-500 ring-4 ring-white" />
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <b className="text-navy-900">{nameOf(u.byId)}</b> · {fmtDt(u.at, ops.today)}
                  <Badge color="navy">{u.progress}%</Badge>
                </div>
                <p className="mt-0.5 text-[13px] text-navy-800">{u.text}</p>
              </li>
            ))}
            <li className="relative pl-6">
              <span className="absolute -left-[9px] top-0.5 h-4 w-4 rounded-full bg-navy-200 ring-4 ring-white" />
              <div className="text-xs text-slate-500"><b className="text-navy-900">Project created</b> · {fmtDt(p.createdAt, ops.today)}</div>
              <p className="mt-0.5 text-[13px] text-navy-800">Assigned to {nameOf(p.officerId)} by {nameOf(p.createdById)}</p>
            </li>
          </ol>
        </Card>
      </div>

      {newMs && (
        <Modal title="Add project stage" onClose={() => setNewMs(null)} footer={<>
          <Button variant="secondary" onClick={() => setNewMs(null)}>Cancel</Button>
          <Button disabled={!newMs.title.trim()} onClick={() => { ops.addMilestone(p.id, newMs.title.trim(), newMs.dueDate || p.deadline); setNewMs(null); }}><Plus size={14} /> Add</Button>
        </>}>
          <div className="space-y-3">
            <Field label="Stage title *"><Input value={newMs.title} placeholder="e.g. Client UAT & sign-off" onChange={(e) => setNewMs({ ...newMs, title: e.target.value })} /></Field>
            <Field label="Target date"><Input type="date" value={newMs.dueDate} onChange={(e) => setNewMs({ ...newMs, dueDate: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {closeModal && (
        <Modal title={isSA ? "Mark project completed" : "Request final delivery approval"} onClose={() => setCloseModal(false)} footer={<>
          <Button variant="secondary" onClick={() => setCloseModal(false)}>Cancel</Button>
          <Button disabled={!closeNote.trim()} onClick={() => { ops.requestProjectClosure(p.id, me, closeNote.trim(), isSA); setCloseModal(false); }}>
            {isSA ? "Complete project" : "Send to Super Admin"}
          </Button>
        </>}>
          <Field label="Delivery summary / client confirmation *">
            <Textarea rows={3} value={closeNote} placeholder="e.g. Store live, training completed and client approved handover." onChange={(e) => setCloseNote(e.target.value)} />
          </Field>
        </Modal>
      )}

      {rejectNote !== null && (
        <Modal title="Return project closure" onClose={() => setRejectNote(null)} footer={<>
          <Button variant="secondary" onClick={() => setRejectNote(null)}>Back</Button>
          <Button variant="danger" disabled={!rejectNote.trim()} onClick={() => { ops.decideProjectClosure(p.id, false, me, rejectNote.trim()); setRejectNote(null); }}>Return project</Button>
        </>}>
          <Field label="What still needs to be done? *"><Textarea rows={3} value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} /></Field>
        </Modal>
      )}
    </>
  );
}
