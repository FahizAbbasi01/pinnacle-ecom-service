"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Trash2, Plus } from "lucide-react";
import { useRole } from "../role-context";
import { useHR } from "../hr-store";
import { Badge, Card, Empty } from "../ui";
import { Button, Field, Input, Modal } from "../forms";
import { Avatar, STATUS_META, StatusBadge, StageBadge, actorName, canDecide } from "./common";
import { addDays, dateRange, fmtDate, fmtHours, fmtTime, hoursBetween, monthDays, parseYmd } from "@/lib/dates";
import { OFFICE_POLICY } from "@/lib/policy";
import type { DayStatus, LeaveRequest } from "@/lib/hr-types";

type HR = NonNullable<ReturnType<typeof useHR>>;

export function leaveDays(hr: HR, l: LeaveRequest) {
  if (l.type === "Short Leave") return 0;
  return dateRange(l.from, l.to).filter(
    (d) => !OFFICE_POLICY.weeklyOff.includes(parseYmd(d).getDay()) && !hr.holidays.some((h) => h.date === d),
  ).length;
}

/* ------------------------------ Daily sheet ------------------------------ */

export function DailySheet({ hr }: { hr: HR }) {
  const { role } = useRole();
  const [date, setDate] = useState(hr.today);
  const [editing, setEditing] = useState<{ id: string; in: string; out: string } | null>(null);
  const active = hr.employees.filter((e) => e.filingStatus === "Active" && e.joiningDate <= date);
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
              {role === "superadmin" && (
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
                {role === "superadmin" && <th />}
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
                  {role === "superadmin" && (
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
              onClick={() => { hr.setPunch(editing.id, date, editing.in || undefined, editing.out || undefined, actorName(role)); setEditing(null); }}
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
  const t = parseYmd(hr.today);
  const [ym, setYm] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const days = monthDays(ym.y, ym.m);
  const shift = (n: number) => { const d = new Date(ym.y, ym.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }); };
  const isCurrent = ym.y === t.getFullYear() && ym.m === t.getMonth();
  const workingDays = days.filter((d) => d <= hr.today && !OFFICE_POLICY.weeklyOff.includes(parseYmd(d).getDay()) && !hr.holidays.some((h) => h.date === d)).length;
  const active = hr.employees.filter((e) => e.filingStatus === "Active");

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
                      <Link href={`/hrm/employees/${e.id}`}>{e.name}</Link>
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

function DecisionButtons({ stage, onDecide }: { stage: LeaveRequest["stage"]; onDecide: (d: "approve" | "reject" | "forward") => void }) {
  const { role } = useRole();
  if (!canDecide(role, stage)) return null;
  return (
    <div className="flex shrink-0 gap-1.5">
      <Button size="sm" variant="secondary" onClick={() => onDecide("reject")}>Reject</Button>
      {role === "admin" && <Button size="sm" variant="secondary" onClick={() => onDecide("forward")}>Forward</Button>}
      <Button size="sm" onClick={() => onDecide("approve")}>Approve</Button>
    </div>
  );
}

export function LeaveRequests({ hr }: { hr: HR }) {
  const { role } = useRole();
  const [show, setShow] = useState<"pending" | "all">("pending");
  const list = hr.leaves.filter((l) => show === "all" || l.stage === "pending_l1" || l.stage === "pending_l2");
  return (
    <>
      <div className="mb-3 flex gap-1 text-xs">
        {(["pending", "all"] as const).map((s) => (
          <button key={s} onClick={() => setShow(s)} className={`rounded-md px-2.5 py-1 font-medium ${show === s ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>
            {s === "pending" ? "Pending" : "All requests"}
          </button>
        ))}
      </div>
      <Card bodyClass="px-5 py-1">
        {list.length === 0 ? <Empty>No pending leave requests</Empty> : (
          <ul className="divide-y divide-navy-50">
            {list.map((l) => {
              const e = hr.employee(l.employeeId);
              const used = l.type !== "Short Leave" ? hr.leaveUsed(l.employeeId, l.type, parseYmd(l.from).getFullYear()) : 0;
              return (
                <li key={l.id} className="flex flex-wrap items-center gap-3 py-3">
                  <Avatar name={e?.name ?? "?"} src={e?.picture} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13px] font-medium text-navy-900">{e?.name}</span>
                      <Badge color="brand">{l.type}</Badge>
                      <StageBadge stage={l.stage} />
                    </div>
                    <div className="mt-0.5 text-[13px] text-slate-700">
                      {l.type === "Short Leave"
                        ? `${fmtDate(l.from)} · ${l.hours}`
                        : `${fmtDate(l.from)}${l.to !== l.from ? ` – ${fmtDate(l.to)}` : ""} · ${leaveDays(hr, l)} working day${leaveDays(hr, l) === 1 ? "" : "s"}`}
                      <span className="text-slate-500"> · {l.reason}</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      Submitted {fmtDate(l.submittedAt)}
                      {l.type !== "Short Leave" && ` · ${used} of ${OFFICE_POLICY.leaveEntitlement[l.type]} ${l.type.toLowerCase()} days used this year`}
                      {l.decidedBy && ` · by ${l.decidedBy}`}
                    </div>
                  </div>
                  <DecisionButtons stage={l.stage} onDecide={(d) => hr.decideLeave(l.id, d, actorName(role))} />
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {role === "admin" && <p className="mt-2 text-xs text-slate-400">Approve routine leaves yourself, or Forward to the Super Admin for a final decision.</p>}
    </>
  );
}

export function CorrectionRequests({ hr }: { hr: HR }) {
  const { role } = useRole();
  const list = [...hr.corrections].sort((a, b) => Number(b.stage.startsWith("pending")) - Number(a.stage.startsWith("pending")));
  return (
    <Card bodyClass="px-5 py-1">
      {list.length === 0 ? <Empty>No correction requests</Empty> : (
        <ul className="divide-y divide-navy-50">
          {list.map((c) => {
            const p = hr.punchOf(c.employeeId, c.date);
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-medium text-navy-900">{hr.nameOf(c.employeeId)}</span>
                    <span className="text-xs text-slate-500">{fmtDate(c.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                    <StageBadge stage={c.stage} />
                  </div>
                  <div className="mt-0.5 text-[13px] text-slate-700">
                    Recorded: in {fmtTime(p?.checkIn)}, out {fmtTime(p?.checkOut)} → Requested:
                    {c.checkIn && <> in <b>{fmtTime(c.checkIn)}</b></>}
                    {c.checkOut && <> out <b>{fmtTime(c.checkOut)}</b></>}
                  </div>
                  <div className="text-xs text-slate-500">{c.reason}{c.decidedBy && ` · by ${c.decidedBy}`}</div>
                </div>
                <DecisionButtons stage={c.stage} onDecide={(d) => hr.decideCorrection(c.id, d, actorName(role))} />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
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
