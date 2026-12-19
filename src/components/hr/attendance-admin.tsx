"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Trash2, Plus } from "lucide-react";
import { useRole } from "../role-context";
import { useHR } from "../hr-store";
import { Badge, Card, Empty } from "../ui";
import { Button, Field, Input, Modal } from "../forms";
import { ApprovalTrail, Avatar, STATUS_META, StatusBadge, StageBadge } from "./common";
import { useActor } from "../crm/common";
import { canActOn } from "@/lib/approvals";
import { addDays, dateRange, fmtDate, fmtHours, fmtTime, hoursBetween, monthDays, parseYmd } from "@/lib/dates";
import { OFFICE_POLICY, countsFrom } from "@/lib/policy";
import type { DayStatus, LeaveRequest, RequestStage } from "@/lib/hr-types";

type HR = NonNullable<ReturnType<typeof useHR>>;

export function leaveDays(hr: HR, l: LeaveRequest) {
  if (l.type === "Short Leave") return 0;
  return dateRange(l.from, l.to).filter(
    (d) => !OFFICE_POLICY.weeklyOff.includes(parseYmd(d).getDay()) && !hr.holidays.some((h) => h.date === d),
  ).length;
}

/* ------------------------------ Daily sheet ------------------------------ */

export function DailySheet({ hr }: { hr: HR }) {
  const { can, inScope, me } = useActor();
  const canEditPunch = can("hrm/attendance", 3);
  const [date, setDate] = useState(hr.today);
  const [editing, setEditing] = useState<{ id: string; in: string; out: string } | null>(null);
  const active = hr.employees.filter((e) => e.filingStatus === "Active" && countsFrom(e.joiningDate) <= date && inScope("hrm/attendance", [e.id]));
  const rows = active.map((e) => ({ e, p: hr.punchOf(e.id, date), s: hr.statusOf(e.id, date) }));
  const counts = (["present", "late", "leave", "absent"] as DayStatus[]).map((s) => [s, rows.filter((r) => r.s === s).length] as const);
  const isToday = date === hr.today;
  const holiday = hr.holidays.find((h) => h.date === date);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><ChevronLeft size={14} /></Button>
        <Input type="date" value={date} max={hr.today} onChange={(e) => e.target.value && setDate(e.target.value)} className="!w-40" />
        <Button variant="secondary" size="sm" disabled={date >= hr.today} onClick={() => setDate(addDays(date, 1))} aria-label="Next day"><ChevronRight size={14} /></Button>
        {!isToday && <Button variant="ghost" size="sm" onClick={() => setDate(hr.today)}>Today</Button>}
        <span className="ml-1 text-[13px] text-slate-500">{fmtDate(date, { weekday: "long", day: "numeric", month: "long" })}</span>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {counts.map(([s, n]) => (
            <Badge key={s} color={STATUS_META[s].color}>{s === "absent" && isToday ? "Not checked in" : STATUS_META[s].label}: {n}</Badge>
          ))}
        </div>
      </div>

      {holiday && <div className="mb-3 rounded-lg bg-brand-50 px-4 py-2 text-[13px] text-brand-700">Public holiday: {holiday.name}</div>}
      {!holiday && OFFICE_POLICY.weeklyOff.includes(parseYmd(date).getDay()) && (
        <div className="mb-3 rounded-lg bg-slate-100 px-4 py-2 text-[13px] text-slate-600">Sunday – weekly off</div>
      )}

      <Card bodyClass="p-0">
        {/* Phones: cards */}
        <ul className="divide-y divide-navy-50 md:hidden">
          {rows.map(({ e, p, s }) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={e.name} src={e.picture} size={38} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-navy-900">{e.name}</div>
                <div className="tabular text-xs text-slate-500">
                  {p?.checkIn ? <>In {fmtTime(p.checkIn)} · Out {p.checkOut ? fmtTime(p.checkOut) : isToday ? "—" : <span className="text-rose-600">missing</span>}</> : e.department}
                </div>
              </div>
              <StatusBadge status={s} today={isToday} />
              {canEditPunch && (
                <button
                  className="grid h-9 w-9 place-items-center rounded-full text-slate-400 active:bg-navy-50" aria-label={`Edit ${e.name}`}
                  onClick={() => setEditing({ id: e.id, in: p?.checkIn ?? "", out: p?.checkOut ?? "" })}
                ><Pencil size={15} /></button>
              )}
            </li>
          ))}
        </ul>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="bg-navy-50/60 text-xs font-semibold text-navy-700/70">
              <tr>
                <th className="px-4 py-2.5 font-medium">Employee</th>
                <th className="px-4 py-2.5 font-medium">Check in</th>
                <th className="px-4 py-2.5 font-medium">Check out</th>
                <th className="px-4 py-2.5 font-medium">Hours</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Note</th>
                {canEditPunch && <th />}
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {rows.map(({ e, p, s }) => (
                <tr key={e.id} className="hover:bg-navy-50/50">
                  <td className="px-4 py-2">
                    <Link href={`/hrm/employees/${e.id}`} className="flex items-center gap-2.5">
                      <Avatar name={e.name} src={e.picture} size={28} />
                      <div>
                        <div className="font-medium text-navy-900">{e.name}</div>
                        <div className="text-xs text-slate-500">{e.department}</div>
                      </div>
                    </Link>
                  </td>
                  <td className="tabular px-4 py-2 text-slate-700">{fmtTime(p?.checkIn)}</td>
                  <td className="tabular px-4 py-2 text-slate-700">
                    {p?.checkOut ? fmtTime(p.checkOut) : p?.checkIn && !isToday ? <span className="text-rose-600">Missing</span> : "—"}
                  </td>
                  <td className="tabular px-4 py-2 text-slate-700">{fmtHours(hoursBetween(p?.checkIn, p?.checkOut))}</td>
                  <td className="px-4 py-2"><StatusBadge status={s} today={isToday} /></td>
                  <td className="max-w-48 truncate px-4 py-2 text-xs text-slate-400">{p?.editedBy ? `Edited by ${p.editedBy}` : ""}</td>
                  {canEditPunch && (
                    <td className="px-2">
                      <button
                        className="text-slate-400 hover:text-brand-600" aria-label={`Edit ${e.name}`}
                        onClick={() => setEditing({ id: e.id, in: p?.checkIn ?? "", out: p?.checkOut ?? "" })}
                      ><Pencil size={14} /></button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {editing && (
        <Modal
          title={`Edit attendance · ${hr.nameOf(editing.id)}`}
          onClose={() => setEditing(null)}
          footer={<>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              disabled={!!editing.in && !!editing.out && editing.out <= editing.in}
              onClick={() => { hr.setPunch(editing.id, date, editing.in || undefined, editing.out || undefined, hr.nameOf(me)); setEditing(null); }}
            >Save</Button>
          </>}
        >
          <p className="mb-3 text-xs text-slate-500">{fmtDate(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}. Clear both times to mark absent.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Check in"><Input type="time" value={editing.in} onChange={(e) => setEditing({ ...editing, in: e.target.value })} /></Field>
            <Field label="Check out" error={editing.in && editing.out && editing.out <= editing.in ? "Must be after check in" : undefined}>
              <Input type="time" value={editing.out} onChange={(e) => setEditing({ ...editing, out: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}
    </>
  );
}

/* ---------------------------- Monthly summary ---------------------------- */

export function MonthlySummary({ hr }: { hr: HR }) {
  const { inScope } = useActor();
  const t = parseYmd(hr.today);
  const [ym, setYm] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const days = monthDays(ym.y, ym.m);
  const shift = (n: number) => { const d = new Date(ym.y, ym.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }); };
  const isCurrent = ym.y === t.getFullYear() && ym.m === t.getMonth();
  const workingDays = days.filter((d) => d <= hr.today && !OFFICE_POLICY.weeklyOff.includes(parseYmd(d).getDay()) && !hr.holidays.some((h) => h.date === d)).length;
  const active = hr.employees.filter((e) => e.filingStatus === "Active" && inScope("hrm/attendance", [e.id]));

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={14} /></Button>
        <span className="w-36 text-center text-sm font-medium text-navy-800">{new Date(ym.y, ym.m).toLocaleDateString("en-PK", { month: "long", year: "numeric" })}</span>
        <Button variant="secondary" size="sm" disabled={isCurrent} onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={14} /></Button>
        <span className="ml-2 text-xs text-slate-500">{workingDays} working days{isCurrent ? " so far" : ""}</span>
        <div className="ml-auto flex flex-wrap gap-3 text-[11px] text-slate-500">
          {(["present", "late", "absent", "leave", "holiday", "off"] as DayStatus[]).map((s) => (
            <span key={s} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-sm ${STATUS_META[s].cell}`} />{STATUS_META[s].label}</span>
          ))}
        </div>
      </div>

      <Card bodyClass="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-[13px]">
            <thead className="bg-navy-50/60 text-xs font-semibold text-navy-700/70">
              <tr>
                <th className="sticky left-0 z-10 bg-navy-50 px-4 py-2.5 font-medium">Employee</th>
                <th className="px-2 py-2.5 font-medium">Days</th>
                <th className="px-2 py-2.5 text-right font-medium">Present</th>
                <th className="px-2 py-2.5 text-right font-medium">Late</th>
                <th className="px-2 py-2.5 text-right font-medium">Absent</th>
                <th className="px-2 py-2.5 text-right font-medium">Leave</th>
                <th className="px-4 py-2.5 text-right font-medium">Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {active.map((e) => {
                const st = days.map((d) => (d === hr.today && hr.statusOf(e.id, d) === "absent" ? "upcoming" : hr.statusOf(e.id, d)));
                const c = (s: DayStatus) => st.filter((x) => x === s).length;
                const hours = days.reduce((sum, d) => { const p = hr.punchOf(e.id, d); return sum + hoursBetween(p?.checkIn, p?.checkOut); }, 0);
                return (
                  <tr key={e.id} className="hover:bg-navy-50/50">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-4 py-2 font-medium text-navy-900">
                      <Link href={`/hrm/attendance/report/${e.id}?m=${ym.y}-${String(ym.m + 1).padStart(2, "0")}`} className="hover:text-brand-600" title="Open printable report">{e.name}</Link>
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex gap-[2px]">
                        {st.map((s, i) => (
                          <span key={i} title={`${fmtDate(days[i], { day: "numeric", month: "short" })}: ${STATUS_META[s].label}`} className={`h-4 w-3 rounded-[2px] ${STATUS_META[s].cell}`} />
                        ))}
                      </div>
                    </td>
                    <td className="tabular px-2 py-2 text-right">{c("present")}</td>
                    <td className={`tabular px-2 py-2 text-right ${c("late") >= 3 ? "font-semibold text-amber-600" : ""}`}>{c("late")}</td>
                    <td className={`tabular px-2 py-2 text-right ${c("absent") ? "font-semibold text-rose-600" : ""}`}>{c("absent")}</td>
                    <td className="tabular px-2 py-2 text-right">{c("leave")}</td>
                    <td className="tabular px-4 py-2 text-right text-slate-600">{Math.round(hours)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mt-2 text-xs text-slate-400">Late = check-in after {OFFICE_POLICY.shiftStart.h}:{String(OFFICE_POLICY.shiftStart.m + OFFICE_POLICY.graceMinutes).padStart(2, "0")} AM ({OFFICE_POLICY.graceMinutes}-minute grace). Highlighted: 3 or more late days, or any absence. Deductions are applied in payroll (Phase 5).</p>
    </>
  );
}

/* ------------------------------- Requests -------------------------------- */

type ReqFilter = "mine" | "pending" | "all";

function useRequestTools(hr: HR) {
  const r = useRole();
  const a = useActor();
  const who = { id: r.me, panel: r.role, canApprove: r.canApprove };
  const canAct = (stage: RequestStage, employeeId: string) =>
    canActOn(stage, who, { id: employeeId, supervisorId: hr.employee(employeeId)?.supervisorId });
  // Visible: inside attendance scope, or something this person must approve (their team).
  const visible = (employeeId: string, stage: RequestStage) =>
    a.inScope("hrm/attendance", [employeeId]) || canAct(stage, employeeId) || hr.employee(employeeId)?.supervisorId === r.me;
  return { me: r.me, canAct, visible };
}

function FilterPills({ value, onChange, counts }: { value: ReqFilter; onChange: (v: ReqFilter) => void; counts: Record<ReqFilter, number> }) {
  const items: { id: ReqFilter; label: string }[] = [
    { id: "mine", label: "Waiting for me" }, { id: "pending", label: "All pending" }, { id: "all", label: "All requests" },
  ];
  return (
    <div className="mb-3 flex flex-wrap gap-2 print:hidden">
      {items.map((i) => (
        <button key={i.id} onClick={() => onChange(i.id)}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold ${value === i.id ? "bg-navy-900 text-white" : "bg-white text-navy-700/75 ring-1 ring-navy-100"}`}>
          {i.label}<span className={`rounded-full px-1.5 text-[10px] font-bold ${value === i.id ? "bg-white/20" : "bg-navy-50"}`}>{counts[i.id]}</span>
        </button>
      ))}
    </div>
  );
}

function DecisionButtons({ show, onApprove, onReject }: { show: boolean; onApprove: () => void; onReject: () => void }) {
  if (!show) return null;
  return (
    <div className="flex shrink-0 gap-1.5 print:hidden">
      <Button size="sm" variant="secondary" onClick={onReject}>Reject</Button>
      <Button size="sm" onClick={onApprove}>Approve</Button>
    </div>
  );
}

function RejectModal({ onClose, onReject }: { onClose: () => void; onReject: (note: string) => void }) {
  const [note, setNote] = useState("");
  return (
    <Modal title="Reject request" onClose={onClose} footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant="danger" onClick={() => onReject(note.trim())}>Reject</Button>
    </>}>
      <Field label="Reason (the employee will see this)"><Input value={note} placeholder="e.g. Month-end targets" onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  );
}

export function LeaveRequests({ hr }: { hr: HR }) {
  const { me, canAct, visible } = useRequestTools(hr);
  const [show, setShow] = useState<ReqFilter>("mine");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const all = hr.leaves.filter((l) => visible(l.employeeId, l.stage));
  const pending = all.filter((l) => l.stage.startsWith("pending"));
  const mine = pending.filter((l) => canAct(l.stage, l.employeeId));
  const list = show === "mine" ? mine : show === "pending" ? pending : all;
  return (
    <>
      <FilterPills value={show} onChange={setShow} counts={{ mine: mine.length, pending: pending.length, all: all.length }} />
      <Card bodyClass="px-4 py-1 sm:px-5">
        {list.length === 0 ? <Empty>{show === "mine" ? "Nothing is waiting for your approval" : "No leave requests"}</Empty> : (
          <ul className="divide-y divide-navy-50">
            {list.map((l) => {
              const e = hr.employee(l.employeeId);
              const used = l.type !== "Short Leave" ? hr.leaveUsed(l.employeeId, l.type, parseYmd(l.from).getFullYear()) : 0;
              const days = leaveDays(hr, l);
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-3 py-3">
                  <Avatar name={e?.name ?? "?"} src={e?.picture} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-navy-900">{e?.name}</span>
                      <Badge color="brand">{l.type}</Badge>
                      <StageBadge stage={l.stage} />
                    </div>
                    <div className="mt-0.5 text-[13px] text-slate-700">
                      {l.type === "Short Leave"
                        ? `${fmtDate(l.from)} · ${l.hours}`
                        : `${fmtDate(l.from)}${l.to !== l.from ? ` – ${fmtDate(l.to)}` : ""} · ${days} working day${days === 1 ? "" : "s"}`}
                      <span className="text-slate-500"> · {l.reason}</span>
                    </div>
                    <div className="mt-1"><ApprovalTrail path={l.path} trail={l.trail} stage={l.stage} nameOf={hr.nameOf} /></div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Sent {fmtDate(l.submittedAt)}
                      {l.type !== "Short Leave" && ` · ${used} of ${OFFICE_POLICY.leaveEntitlement[l.type]} ${l.type.toLowerCase()} days used this year`}
                    </div>
                  </div>
                  <DecisionButtons show={canAct(l.stage, l.employeeId)} onApprove={() => hr.decideLeave(l.id, "approve", me)} onReject={() => setRejecting(l.id)} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <p className="mt-2 text-xs text-slate-400 print:hidden">Each request goes Supervisor → Admin → Super Admin (set in Office Policy). People without a supervisor start at Admin.</p>
      {rejecting && <RejectModal onClose={() => setRejecting(null)} onReject={(note) => { hr.decideLeave(rejecting, "reject", me, note); setRejecting(null); }} />}
    </>
  );
}

export function CorrectionRequests({ hr }: { hr: HR }) {
  const { me, canAct, visible } = useRequestTools(hr);
  const [show, setShow] = useState<ReqFilter>("mine");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const all = hr.corrections.filter((c) => visible(c.employeeId, c.stage));
  const pending = all.filter((c) => c.stage.startsWith("pending"));
  const mine = pending.filter((c) => canAct(c.stage, c.employeeId));
  const list = show === "mine" ? mine : show === "pending" ? pending : all;
  return (
    <>
      <FilterPills value={show} onChange={setShow} counts={{ mine: mine.length, pending: pending.length, all: all.length }} />
      <Card bodyClass="px-4 py-1 sm:px-5">
        {list.length === 0 ? <Empty>{show === "mine" ? "Nothing is waiting for your approval" : "No correction requests"}</Empty> : (
          <ul className="divide-y divide-navy-50">
            {list.map((c) => {
              const p = hr.punchOf(c.employeeId, c.date);
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-semibold text-navy-900">{hr.nameOf(c.employeeId)}</span>
                      <span className="text-xs text-slate-500">{fmtDate(c.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                      <StageBadge stage={c.stage} />
                    </div>
                    <div className="mt-0.5 text-[13px] text-slate-700">
                      Recorded: in {fmtTime(p?.checkIn)}, out {fmtTime(p?.checkOut)} → Requested:
                      {c.checkIn && <> in <b>{fmtTime(c.checkIn)}</b></>}
                      {c.checkOut && <> out <b>{fmtTime(c.checkOut)}</b></>}
                    </div>
                    <div className="text-xs text-slate-500">{c.reason}</div>
                    <div className="mt-1"><ApprovalTrail path={c.path} trail={c.trail} stage={c.stage} nameOf={hr.nameOf} /></div>
                  </div>
                  <DecisionButtons show={canAct(c.stage, c.employeeId)} onApprove={() => hr.decideCorrection(c.id, "approve", me)} onReject={() => setRejecting(c.id)} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {rejecting && <RejectModal onClose={() => setRejecting(null)} onReject={(note) => { hr.decideCorrection(rejecting, "reject", me, note); setRejecting(null); }} />}
    </>
  );
}

/* -------------------------------- Holidays ------------------------------- */

export function Holidays({ hr, editable }: { hr: HR; editable: boolean }) {
  const [form, setForm] = useState({ date: "", name: "" });
  const upcoming = hr.holidays.filter((h) => h.date >= hr.today);
  const past = hr.holidays.filter((h) => h.date < hr.today);
  const exists = hr.holidays.some((h) => h.date === form.date);

  const list = (items: typeof hr.holidays, muted = false) => (
    <ul className="divide-y divide-navy-50">
      {items.map((h) => (
        <li key={h.date} className={`flex items-center gap-3 py-2.5 text-[13px] ${muted ? "text-slate-400" : ""}`}>
          <span className="tabular w-36 text-slate-500">{fmtDate(h.date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
          <span className={`flex-1 font-medium ${muted ? "" : "text-navy-800"}`}>{h.name}</span>
          {editable && !muted && (
            <button onClick={() => hr.removeHoliday(h.date)} className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${h.name}`}><Trash2 size={14} /></button>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card title={`Upcoming holidays (${upcoming.length})`} className="lg:col-span-2">
        {upcoming.length ? list(upcoming) : <Empty>No upcoming holidays</Empty>}
        {past.length > 0 && <>
          <div className="mt-4 text-xs font-medium text-slate-400">Past</div>
          {list(past, true)}
        </>}
      </Card>
      {editable ? (
        <Card title="Add a holiday">
          <div className="space-y-3">
            <Field label="Date" error={exists ? "Already a holiday" : undefined}><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label="Name"><Input value={form.name} placeholder="e.g. Eid-ul-Fitr" onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Button disabled={!form.date || !form.name.trim() || exists} onClick={() => { hr.addHoliday({ date: form.date, name: form.name.trim() }); setForm({ date: "", name: "" }); }}>
              <Plus size={14} /> Publish holiday
            </Button>
            <p className="text-xs text-slate-500">Eid and other moon-based holidays change every year, so add them once the dates are announced. Holidays aren&apos;t counted as absent or as leave.</p>
          </div>
        </Card>
      ) : (
        <Card title="About holidays"><p className="text-[13px] text-slate-600">The holiday calendar is published by the Super Admin. Sundays are the weekly off.</p></Card>
      )}
    </div>
  );
}
