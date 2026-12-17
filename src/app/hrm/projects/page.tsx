"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, Download, FolderKanban, Lock, Plus, Trash2, Clock } from "lucide-react";
import { useOps } from "@/components/ops-store";
import { useCRM } from "@/components/crm-store";
import { useOffice } from "@/components/office-store";
import { useActor, PersonSelect, Pills, SearchInput, downloadCsv } from "@/components/crm/common";
import { useQueryAction } from "@/components/quick-actions";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Progress, Stat } from "@/components/ui";
import { PROJECT_STATUS, type ProjectItem } from "@/lib/ops-types";
import { addDays, fmtDate } from "@/lib/dates";

type View = "active" | "attention" | "closure" | "completed" | "all";

export default function ProjectsPage() {
  const ops = useOps();
  const crm = useCRM();
  const office = useOffice();
  const router = useRouter();
  const { me, myDept, isSA, nameOf, employees, can, scope, inScope } = useActor();
  const [view, setView] = useState<View>("active");
  const [q, setQ] = useState("");
  const [officer, setOfficer] = useState("");
  const [adding, setAdding] = useState(false);
  const [tried, setTried] = useState(false);
  const [d, setD] = useState({
    name: "", clientId: "", client: "", service: "", officerId: "", startDate: "", deadline: "", description: "",
    milestones: [{ title: "Kickoff & requirements", dueDate: "" }, { title: "Delivery & client sign-off", dueDate: "" }],
  });

  const canAdd = can("hrm/projects", 2);
  const isFull = can("hrm/projects", 3);
  const sc = scope("hrm/projects");
  const own = sc === "own";

  const openNew = () => {
    if (!ops || !canAdd) return;
    setTried(false);
    setD({
      name: "", clientId: "", client: "", service: office?.services[0]?.name ?? "",
      officerId: own ? me : "", startDate: ops.today, deadline: addDays(ops.today, 14), description: "",
      milestones: [
        { title: "Initial setup & draft", dueDate: addDays(ops.today, 5) },
        { title: "Final delivery & handover", dueDate: addDays(ops.today, 13) },
      ],
    });
    setAdding(true);
  };
  useQueryAction("new", openNew);

  const base = useMemo(() => {
    if (!ops) return [];
    return ops.projects.filter((p) => inScope("hrm/projects", [p.officerId, ...p.teamIds, p.createdById]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ops, me, sc, myDept]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const isAct = (p: ProjectItem) => p.status !== "completed";
    const isAtt = (p: ProjectItem) => p.status === "at_risk" || p.status === "delayed";
    return base
      .filter((p) =>
        (view === "all" ||
          (view === "active" ? isAct(p)
            : view === "attention" ? isAtt(p)
            : view === "closure" ? p.status === "pending_closure"
            : p.status === "completed")) &&
        (!officer || p.officerId === officer) &&
        (!s || [p.id, p.name, p.client, p.service, nameOf(p.officerId)].some((v) => v.toLowerCase().includes(s))),
      )
      .sort((a, b) => a.deadline.localeCompare(b.deadline));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, view, q, officer]);

  if (!ops) return <Loading />;
  if (!can("hrm/projects")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to Projects &amp; Tracking.</div></Card>;

  const officers = employees.map((e) => ({ id: e.id, name: `${e.name} – ${e.department}` }));
  const clients = (crm?.clients ?? []).filter((c) => !c.archived);
  const services = [...(office?.services.map((s) => s.name) ?? []), "Other"];

  const active = base.filter((p) => p.status !== "completed");
  const attention = base.filter((p) => p.status === "at_risk" || p.status === "delayed");
  const closure = base.filter((p) => p.status === "pending_closure");
  const completed = base.filter((p) => p.status === "completed");

  const errs = {
    name: !d.name.trim() ? "Project name is required" : "",
    client: !d.client.trim() ? "Client name is required" : "",
    service: !d.service.trim() ? "Select or enter a service" : "",
    officerId: !d.officerId ? "Choose the project officer" : "",
    deadline: !d.deadline || d.deadline < d.startDate ? "Deadline must be on or after start date" : "",
  };

  const saveNew = () => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    const ms = d.milestones.filter((m) => m.title.trim()).map((m) => ({ title: m.title.trim(), dueDate: m.dueDate || d.deadline }));
    const id = ops.addProject({
      name: d.name.trim(),
      clientId: d.clientId || undefined,
      client: d.client.trim(),
      service: d.service.trim(),
      officerId: d.officerId,
      teamIds: [d.officerId],
      startDate: d.startDate,
      deadline: d.deadline,
      description: d.description.trim(),
      createdById: me,
      milestones: ms,
    });
    setAdding(false);
    router.push(`/hrm/projects/${id}`);
  };

  return (
    <>
      <PageHeader
        title={own ? "My Projects" : "Projects & Tracking"}
        subtitle={own ? "Projects assigned to you – open one to update stages and progress" : "Track client project delivery, milestones, officers and final approvals"}
        right={
          <div className="flex gap-2">
            {isFull && (
              <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => downloadCsv(
                `projects-${ops.today}.csv`,
                ["ID", "Project", "Client", "Service", "Officer", "Start", "Deadline", "Progress %", "Status"],
                rows.map((p) => [p.id, p.name, p.client, p.service, nameOf(p.officerId), p.startDate, p.deadline, p.progress, PROJECT_STATUS[p.status].label]),
              )}><Download size={14} /> Export</Button>
            )}
            {canAdd && <Button onClick={openNew}><Plus size={15} /> New project</Button>}
          </div>
        }
      />

      {isSA && closure.length > 0 && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-[13px] text-sky-900">
          <Clock size={16} className="shrink-0" />
          <div className="flex-1"><b>{closure.length} project{closure.length > 1 ? "s" : ""} waiting for final delivery approval:</b> {closure.map((p) => `${p.name} (${p.client})`).join(" · ")}</div>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active projects" color="indigo" value={String(active.length)} icon={FolderKanban} hint={`${active.filter((p) => p.status === "on_track").length} on track`} />
        <Stat label="At risk / delayed" value={String(attention.length)} icon={AlertTriangle} tone={attention.length ? "bad" : "good"} hint={attention.length ? "Needs follow-up" : "None delayed"} />
        <Stat label="Closure pending" color="sky" value={String(closure.length)} icon={Clock} hint="Awaiting Super Admin" />
        <Stat label="Completed" value={String(completed.length)} icon={CheckCircle2} tone="good" />
      </div>

      <div className="mb-3">
        <Pills<View> value={view} onChange={setView} items={[
          { id: "active", label: "Active", count: active.length },
          { id: "attention", label: "At risk / delayed", count: attention.length },
          { id: "closure", label: "Closure pending", count: closure.length },
          { id: "completed", label: "Completed", count: completed.length },
          { id: "all", label: "All", count: base.length },
        ]} />
      </div>

      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
          <SearchInput value={q} onChange={setQ} placeholder="Search project, client, service, officer" />
          {!own && <PersonSelect value={officer} onChange={setOfficer} people={officers} allLabel="All officers" className="!w-auto flex-1 sm:!w-48 sm:flex-none" />}
        </div>

        {rows.length === 0 ? <Empty>No projects here</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((p) => {
              const doneMs = p.milestones.filter((m) => m.done).length;
              const late = p.status !== "completed" && p.deadline < ops.today;
              const tone = p.status === "completed" ? "green" : p.status === "delayed" ? "red" : p.status === "at_risk" ? "amber" : "brand";
              return (
                <li key={p.id}>
                  <Link href={`/hrm/projects/${p.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3.5 hover:bg-navy-50/50 sm:px-5">
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-400">{p.id}</span>
                        <Badge color={PROJECT_STATUS[p.status].color}>{PROJECT_STATUS[p.status].label}</Badge>
                        {late && <Badge color="red">Past deadline</Badge>}
                      </div>
                      <div className="mt-1 truncate text-[14px] font-bold text-navy-900">{p.client} – {p.name}</div>
                      <div className="text-xs text-slate-500">
                        {p.service} · Officer: <b className="font-semibold text-navy-800">{nameOf(p.officerId)}</b> · Due {fmtDate(p.deadline)}
                        {p.milestones.length > 0 && ` · ${doneMs}/${p.milestones.length} stages`}
                      </div>
                    </div>
                    <div className="w-full sm:w-44">
                      <div className="mb-1 flex justify-between text-xs font-semibold text-navy-800">
                        <span>Progress</span>
                        <span className="tabular">{p.progress}%</span>
                      </div>
                      <Progress value={p.progress} tone={tone} />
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
        <Modal wide title="New project" onClose={() => setAdding(false)} footer={<>
          <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
          <Button onClick={saveNew}>Create project</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Client (pick existing or type below)" className="sm:col-span-2">
              <Select value={d.clientId} onChange={(e) => {
                const c = clients.find((x) => x.id === e.target.value);
                setD({ ...d, clientId: e.target.value, client: c ? (c.businessName || c.name) : d.client });
              }} options={[{ value: "", label: "Custom / new client…" }, ...clients.map((c) => ({ value: c.id, label: `${c.businessName || c.name} – ${c.name}` }))]} />
            </Field>
            <Field label="Client name *" error={tried ? errs.client : ""}><Input value={d.client} onChange={(e) => setD({ ...d, client: e.target.value })} /></Field>
            <Field label="Project name *" error={tried ? errs.name : ""}><Input value={d.name} placeholder="e.g. Daraz store launch" onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
            <Field label="Service *" error={tried ? errs.service : ""}>
              <Select value={services.includes(d.service) ? d.service : "Other"} onChange={(e) => setD({ ...d, service: e.target.value })} options={services} />
            </Field>
            <Field label="Project officer *" error={tried ? errs.officerId : ""}>
              <PersonSelect value={d.officerId} onChange={(v) => setD({ ...d, officerId: v })} people={officers} allLabel="Choose officer…" />
            </Field>
            <Field label="Start date"><Input type="date" value={d.startDate} onChange={(e) => setD({ ...d, startDate: e.target.value })} /></Field>
            <Field label="Deadline *" error={tried ? errs.deadline : ""}><Input type="date" value={d.deadline} onChange={(e) => setD({ ...d, deadline: e.target.value })} /></Field>
            <Field label="Scope / description" className="sm:col-span-2"><Textarea rows={2} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} /></Field>
          </div>
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-navy-700/80">Stages / milestones</span>
              <button type="button" className="text-xs font-semibold text-brand-600" onClick={() => setD({ ...d, milestones: [...d.milestones, { title: "", dueDate: d.deadline }] })}>+ Add stage</button>
            </div>
            <div className="space-y-2">
              {d.milestones.map((m, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input value={m.title} placeholder={`Stage ${i + 1}`} onChange={(e) => setD({ ...d, milestones: d.milestones.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                  <Input type="date" className="!w-40" value={m.dueDate} onChange={(e) => setD({ ...d, milestones: d.milestones.map((x, j) => (j === i ? { ...x, dueDate: e.target.value } : x)) })} />
                  {d.milestones.length > 1 && (
                    <button type="button" className="text-slate-400 hover:text-rose-600" onClick={() => setD({ ...d, milestones: d.milestones.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
