"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Clock, Download, ListTodo, Lock, Plus, Send, Target, Trash2, AlertTriangle } from "lucide-react";
import { useOps } from "@/components/ops-store";
import { useActor, PersonSelect, Pills, SearchInput, downloadCsv } from "@/components/crm/common";
import { useQueryAction } from "@/components/quick-actions";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Progress, Stat } from "@/components/ui";
import { TASK_PRIORITY, TASK_STATUS, type TaskItem, type TaskKind, type TaskPriority, type TaskStatus } from "@/lib/ops-types";
import { addDays, fmtDt, parseDt } from "@/lib/dates";

type View = "open" | "due" | "overdue" | "targets" | "completed" | "all";

export default function TasksPage() {
  const ops = useOps();
  const { me, myDept, nameOf, employees, can, scope, inScope, isSA } = useActor();
  const [view, setView] = useState<View>("open");
  const [confirmDelTask, setConfirmDelTask] = useState(false);
  const [q, setQ] = useState("");
  const [prio, setPrio] = useState("");
  const [who, setWho] = useState("");
  const [adding, setAdding] = useState(false);
  const [tried, setTried] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [updText, setUpdText] = useState("");
  const [updStatus, setUpdStatus] = useState<TaskStatus | "">("");
  const [updVal, setUpdVal] = useState<string>("");
  const [d, setD] = useState({
    kind: "task" as TaskKind, title: "", description: "", priority: "medium" as TaskPriority,
    assigneeId: "", dueDate: "", dueTime: "17:00", targetValue: 10, unit: "deals",
  });

  const canAdd = can("hrm/tasks", 2);
  const isFull = can("hrm/tasks", 3);
  const sc = scope("hrm/tasks");
  const own = sc === "own";

  const openNew = () => {
    if (!ops || !canAdd) return;
    setTried(false);
    setD({
      kind: "task", title: "", description: "", priority: "medium",
      assigneeId: own ? me : "", dueDate: addDays(ops.today, 2), dueTime: "17:00", targetValue: 10, unit: "deals",
    });
    setAdding(true);
  };
  useQueryAction("new", openNew);

  const base = useMemo(() => {
    if (!ops) return [];
    return ops.tasks.filter((t) => inScope("hrm/tasks", [t.assigneeId, t.createdById]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ops, me, sc, myDept]);

  const rows = useMemo(() => {
    if (!ops) return [];
    const s = q.trim().toLowerCase();
    const isOverdue = (t: TaskItem) => t.status !== "completed" && parseDt(t.dueAt) < ops.now;
    const isDueToday = (t: TaskItem) => t.status !== "completed" && t.dueAt.startsWith(ops.today);
    return base
      .filter((t) =>
        (view === "all" ||
          (view === "open" ? t.status !== "completed"
            : view === "due" ? isDueToday(t)
            : view === "overdue" ? isOverdue(t)
            : view === "targets" ? t.kind === "target"
            : t.status === "completed")) &&
        (!prio || t.priority === prio) &&
        (!who || t.assigneeId === who) &&
        (!s || [t.id, t.title, t.description, nameOf(t.assigneeId)].some((v) => v.toLowerCase().includes(s))),
      )
      .sort((a, b) => {
        if (a.status === "completed" && b.status !== "completed") return 1;
        if (a.status !== "completed" && b.status === "completed") return -1;
        return a.dueAt.localeCompare(b.dueAt);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ops, base, view, q, prio, who]);

  if (!ops) return <Loading />;
  if (!can("hrm/tasks")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to Targets &amp; Tasks.</div></Card>;

  const assignable = sc === "all"
    ? employees.map((e) => ({ id: e.id, name: `${e.name} – ${e.department}` }))
    : sc === "dept"
      ? employees.filter((e) => e.department === myDept).map((e) => ({ id: e.id, name: e.name }))
      : [{ id: me, name: `${nameOf(me)} (me)` }];

  const openCount = base.filter((t) => t.status !== "completed").length;
  const overdueCount = base.filter((t) => t.status !== "completed" && parseDt(t.dueAt) < ops.now).length;
  const dueCount = base.filter((t) => t.status !== "completed" && t.dueAt.startsWith(ops.today)).length;
  const completedCount = base.filter((t) => t.status === "completed").length;
  const targetCount = base.filter((t) => t.kind === "target").length;
  const rate = base.length ? Math.round((completedCount / base.length) * 100) : 0;

  const selected = selectedId ? base.find((t) => t.id === selectedId) : undefined;
  const openDetail = (t: TaskItem) => {
    setSelectedId(t.id);
    setUpdText("");
    setUpdStatus("");
    setUpdVal(t.currentValue !== undefined ? String(t.currentValue) : "");
  };

  const errs = {
    title: !d.title.trim() ? "Title is required" : "",
    assigneeId: !d.assigneeId ? "Choose who this is assigned to" : "",
    dueDate: !d.dueDate ? "Pick a due date" : "",
    targetValue: d.kind === "target" && !(d.targetValue > 0) ? "Enter a target above 0" : "",
  };

  const saveNew = () => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    const emp = employees.find((e) => e.id === d.assigneeId);
    ops.addTask({
      kind: d.kind,
      title: d.title.trim(),
      description: d.description.trim(),
      priority: d.priority,
      assigneeId: d.assigneeId,
      department: emp?.department,
      createdById: me,
      dueAt: `${d.dueDate}T${d.dueTime || "17:00"}`,
      ...(d.kind === "target" ? { targetValue: d.targetValue, currentValue: 0, unit: d.unit.trim() || "units" } : {}),
    });
    setAdding(false);
  };

  const submitUpdate = () => {
    if (!selected) return;
    const nextVal = selected.kind === "target" && updVal !== "" ? Math.max(0, Number(updVal)) : undefined;
    const status = updStatus || undefined;
    const note = updText.trim() || (status ? `Status changed to ${TASK_STATUS[status].label}` : nextVal !== undefined ? `Updated progress to ${nextVal} ${selected.unit ?? ""}` : "");
    if (!note) return;
    ops.addTaskUpdate(selected.id, me, note, status, nextVal);
    setUpdText("");
    setUpdStatus("");
  };

  const cycleStatus = (t: TaskItem) => {
    if (!canAdd) return;
    const next: TaskStatus = t.status === "pending" ? "in_progress" : t.status === "in_progress" ? "completed" : "pending";
    ops.addTaskUpdate(t.id, me, `Marked ${TASK_STATUS[next].label.toLowerCase()}`, next);
  };

  return (
    <>
      <PageHeader
        title={own ? "My Tasks" : "Targets & Tasks"}
        subtitle={own ? "Your assigned tasks and targets – click status to update or open to submit notes" : "Assign daily tasks and measurable targets across departments"}
        right={
          <div className="flex gap-2">
            {isFull && (
              <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => downloadCsv(
                `tasks-${ops.today}.csv`,
                ["ID", "Type", "Title", "Assignee", "Department", "Priority", "Status", "Due", "Target", "Current"],
                rows.map((t) => [t.id, t.kind, t.title, nameOf(t.assigneeId), t.department ?? "", t.priority, t.status, t.dueAt.replace("T", " "), t.targetValue ?? "", t.currentValue ?? ""]),
              )}><Download size={14} /> Export</Button>
            )}
            {canAdd && <Button onClick={openNew}><Plus size={15} /> Assign task / target</Button>}
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open tasks" color="violet" value={String(openCount)} icon={ListTodo} hint={`${dueCount} due today`} />
        <Stat label="Overdue" value={String(overdueCount)} icon={AlertTriangle} tone={overdueCount ? "bad" : "good"} hint={overdueCount ? "Needs immediate attention" : "All on schedule"} />
        <Stat label="Completion rate" value={`${rate}%`} icon={CheckCircle2} tone="good" hint={`${completedCount} of ${base.length} completed`} />
        <Stat label="Targets" color="sky" value={String(targetCount)} icon={Target} hint={`${base.filter((t) => t.kind === "target" && t.status === "completed").length} achieved`} />
      </div>

      <div className="mb-3">
        <Pills<View> value={view} onChange={setView} items={[
          { id: "open", label: "Open", count: openCount },
          { id: "due", label: "Due today", count: dueCount },
          { id: "overdue", label: "Overdue", count: overdueCount },
          { id: "targets", label: "Targets", count: targetCount },
          { id: "completed", label: "Completed", count: completedCount },
          { id: "all", label: "All", count: base.length },
        ]} />
      </div>

      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
          <SearchInput value={q} onChange={setQ} placeholder="Search task #, title, employee" />
          <Select value={prio} onChange={(e) => setPrio(e.target.value)} options={[{ value: "", label: "All priorities" }, { value: "high", label: "High" }, { value: "medium", label: "Medium" }, { value: "low", label: "Low" }]} className="!w-auto flex-1 sm:!w-36 sm:flex-none" />
          {!own && <PersonSelect value={who} onChange={setWho} people={assignable} allLabel="Everyone" className="!w-auto flex-1 sm:!w-48 sm:flex-none" />}
        </div>

        {rows.length === 0 ? <Empty>No tasks or targets here</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((t) => {
              const overdue = t.status !== "completed" && parseDt(t.dueAt) < ops.now;
              const pct = t.kind === "target" && t.targetValue ? Math.min(100, Math.round(((t.currentValue ?? 0) / t.targetValue) * 100)) : undefined;
              return (
                <li key={t.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-navy-50/40 sm:px-5 ${overdue ? "bg-rose-50/35" : ""}`}>
                  <div className="min-w-0 flex-1 cursor-pointer" onClick={() => openDetail(t)}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-400">{t.id}</span>
                      {t.kind === "target" && <Badge color="brand"><Target size={10} className="mr-0.5 inline" />Target</Badge>}
                      <Badge color={TASK_PRIORITY[t.priority].color}>{TASK_PRIORITY[t.priority].label}</Badge>
                      {overdue && <Badge color="red">Overdue</Badge>}
                    </div>
                    <div className={`mt-1 text-[13px] font-semibold ${t.status === "completed" ? "text-slate-400 line-through" : "text-navy-900"}`}>{t.title}</div>
                    <div className="text-xs text-slate-500">
                      {!own && <><b className="font-semibold text-navy-800">{nameOf(t.assigneeId)}</b> · </>}
                      Assigned by {nameOf(t.createdById)} · <Clock size={11} className="inline" /> {fmtDt(t.dueAt, ops.today)}
                      {t.updates.length > 0 && ` · ${t.updates.length} update${t.updates.length > 1 ? "s" : ""}`}
                    </div>
                    {pct !== undefined && (
                      <div className="mt-1.5 flex max-w-xs items-center gap-2">
                        <div className="flex-1"><Progress value={pct} tone={pct >= 100 ? "green" : overdue ? "red" : "brand"} /></div>
                        <span className="tabular text-[11px] font-bold text-navy-800">{t.currentValue ?? 0}/{t.targetValue} {t.unit}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 print:hidden">
                    <button type="button" onClick={() => cycleStatus(t)} title={canAdd ? "Click to change status" : undefined} className="cursor-pointer">
                      <Badge color={TASK_STATUS[t.status].color}>{TASK_STATUS[t.status].label}</Badge>
                    </button>
                    <Button size="sm" variant="secondary" onClick={() => openDetail(t)}>Open</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {adding && (
        <Modal wide title="Assign task or target" onClose={() => setAdding(false)} footer={<>
          <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
          <Button onClick={saveNew}>Save</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Type">
              <Select value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as TaskKind })} options={[{ value: "task", label: "Task (to-do item)" }, { value: "target", label: "Target (measurable goal)" }]} />
            </Field>
            <Field label="Priority">
              <Select value={d.priority} onChange={(e) => setD({ ...d, priority: e.target.value as TaskPriority })} options={[{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }]} />
            </Field>
            <Field label="Title *" error={tried ? errs.title : ""} className="sm:col-span-2">
              <Input value={d.title} placeholder={d.kind === "target" ? "e.g. Close 10 onboarding deals this month" : "e.g. Send revised proposal to Al-Noor"} onChange={(e) => setD({ ...d, title: e.target.value })} />
            </Field>
            <Field label="Assign to *" error={tried ? errs.assigneeId : ""}>
              <PersonSelect value={d.assigneeId} onChange={(v) => setD({ ...d, assigneeId: v })} people={assignable} allLabel="Choose employee…" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Due date *" error={tried ? errs.dueDate : ""}><Input type="date" value={d.dueDate} onChange={(e) => setD({ ...d, dueDate: e.target.value })} /></Field>
              <Field label="Time"><Input type="time" value={d.dueTime} onChange={(e) => setD({ ...d, dueTime: e.target.value })} /></Field>
            </div>
            {d.kind === "target" && (
              <>
                <Field label="Target goal *" error={tried ? errs.targetValue : ""}><Input type="number" min={1} value={d.targetValue || ""} onChange={(e) => setD({ ...d, targetValue: Number(e.target.value) })} /></Field>
                <Field label="Unit"><Input value={d.unit} placeholder="deals / SKUs / % / Rs" onChange={(e) => setD({ ...d, unit: e.target.value })} /></Field>
              </>
            )}
            <Field label="Instructions / details" className="sm:col-span-2">
              <Textarea rows={3} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}

      {selected && (
        <Modal wide title={`${selected.id} · ${selected.title}`} onClose={() => setSelectedId(null)} footer={<>
          {isFull && isSA && (
            <Button variant="danger" className="mr-auto" onClick={() => setConfirmDelTask(true)}>
              <Trash2 size={14} /> Delete
            </Button>
          )}
          <Button variant="secondary" onClick={() => setSelectedId(null)}>Close</Button>
        </>}>
          {confirmDelTask && (
            <Modal title="Delete this task?" onClose={() => setConfirmDelTask(false)} footer={<>
              <Button variant="secondary" onClick={() => setConfirmDelTask(false)}>Cancel</Button>
              <Button variant="danger" onClick={() => { ops.deleteTask(selected.id); setConfirmDelTask(false); setSelectedId(null); }}>Delete task</Button>
            </>}>
              <p className="text-[13px] text-slate-600">Task <b>{selected.id}</b> will be removed from active tasks. It is kept in the audit history (Settings → Activity &amp; Audit) with your name and the date. This can&apos;t be undone here.</p>
            </Modal>
          )}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {selected.kind === "target" && <Badge color="brand">Target</Badge>}
              <Badge color={TASK_PRIORITY[selected.priority].color}>{TASK_PRIORITY[selected.priority].label} priority</Badge>
              <Badge color={TASK_STATUS[selected.status].color}>{TASK_STATUS[selected.status].label}</Badge>
              <span className="text-xs text-slate-500">Due {fmtDt(selected.dueAt, ops.today)}</span>
            </div>
            {selected.description && <p className="rounded-xl bg-navy-50/60 p-3 text-[13px] text-navy-800">{selected.description}</p>}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-xs font-semibold text-navy-700/60">Assigned to</div>
                {isFull ? (
                  <PersonSelect value={selected.assigneeId} onChange={(v) => ops.updateTask(selected.id, { assigneeId: v, department: employees.find((e) => e.id === v)?.department })} people={assignable} className="mt-1" />
                ) : <div className="mt-1 text-sm font-bold text-navy-900">{nameOf(selected.assigneeId)}</div>}
              </div>
              <div>
                <div className="text-xs font-semibold text-navy-700/60">Assigned by</div>
                <div className="mt-1 text-sm font-bold text-navy-900">{nameOf(selected.createdById)}</div>
                <div className="text-xs text-slate-500">{fmtDt(selected.createdAt, ops.today)}</div>
              </div>
            </div>

            {selected.kind === "target" && selected.targetValue && (
              <div className="rounded-xl bg-brand-50/60 p-3 ring-1 ring-brand-100">
                <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-brand-800">
                  <span>Target progress</span>
                  <span className="tabular">{selected.currentValue ?? 0} / {selected.targetValue} {selected.unit}</span>
                </div>
                <Progress value={Math.round(((selected.currentValue ?? 0) / selected.targetValue) * 100)} tone="brand" />
              </div>
            )}

            {canAdd && (
              <div className="rounded-xl border border-navy-100 p-3">
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-navy-700/70">Submit work update</div>
                <div className="space-y-2.5">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Field label="Change status">
                      <Select value={updStatus} onChange={(e) => setUpdStatus(e.target.value as TaskStatus | "")}
                        options={[{ value: "", label: `Keep: ${TASK_STATUS[selected.status].label}` }, { value: "pending", label: "Pending" }, { value: "in_progress", label: "In progress" }, { value: "completed", label: "Completed" }]} />
                    </Field>
                    {selected.kind === "target" && (
                      <Field label={`Progress (${selected.unit ?? "value"})`}>
                        <Input type="number" min={0} value={updVal} onChange={(e) => setUpdVal(e.target.value)} />
                      </Field>
                    )}
                  </div>
                  <Textarea rows={2} value={updText} placeholder="Write what was done…" onChange={(e) => setUpdText(e.target.value)} />
                  <Button size="sm" disabled={!updText.trim() && !updStatus && updVal === String(selected.currentValue ?? "")} onClick={submitUpdate}>
                    <Send size={13} /> Save update
                  </Button>
                </div>
              </div>
            )}

            <div>
              <div className="mb-2 text-xs font-bold uppercase tracking-wider text-navy-700/70">Work updates ({selected.updates.length})</div>
              {selected.updates.length === 0 ? <div className="text-xs text-slate-400">No updates yet.</div> : (
                <ul className="space-y-2">
                  {[...selected.updates].reverse().map((u, i) => (
                    <li key={i} className="rounded-xl bg-navy-50/50 px-3 py-2 text-[13px]">
                      <div className="text-xs text-slate-500"><b className="text-navy-900">{nameOf(u.byId)}</b> · {fmtDt(u.at, ops.today)}</div>
                      <div className="mt-0.5 text-navy-800">{u.text}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
