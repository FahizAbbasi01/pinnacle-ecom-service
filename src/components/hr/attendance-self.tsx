"use client";

import { useQueryAction } from "@/components/quick-actions";
import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, LogIn, LogOut, CheckCircle2, CalendarPlus, Wrench, Printer } from "lucide-react";
import { useRole } from "../role-context";
import { useHR } from "../hr-store";
import { Card, Empty } from "../ui";
import { Button, Field, Input, Modal, Select, Textarea } from "../forms";
import { ApprovalTrail, STATUS_META, StageBadge, StatusBadge } from "./common";
import { leaveDays } from "./attendance-admin";
import { addDays, fmtDate, fmtHours, fmtTime, hoursBetween, minutesOf, monthDays, parseYmd } from "@/lib/dates";
import { OFFICE_POLICY } from "@/lib/policy";
import type { DayStatus, LeaveType } from "@/lib/hr-types";

type HR = NonNullable<ReturnType<typeof useHR>>;

/** Check-in / check-out card, used on the Employee dashboard and My Attendance. */
export function CheckInCard({ hr, employeeId, now }: { hr: HR; employeeId: string; now: Date }) {
  const p = hr.punchOf(employeeId, hr.today);
  const status = hr.statusOf(employeeId, hr.today);
  const end = `${String(OFFICE_POLICY.shiftEnd.h).padStart(2, "0")}:${String(OFFICE_POLICY.shiftEnd.m).padStart(2, "0")}`;
  const nowHm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const worked = p?.checkIn ? hoursBetween(p.checkIn, p.checkOut ?? nowHm) : 0;
  const dayOff = status === "holiday" || status === "off" || status === "leave";
  const early = p?.checkIn && !p.checkOut && minutesOf(nowHm) < minutesOf(end);

  return (
    <Card title="My attendance today">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-slate-500">Checked in</div>
          <div className="tabular text-2xl font-semibold text-navy-900">{p?.checkIn ? fmtTime(p.checkIn) : "—"}</div>
          <div className="mt-1">{p?.checkIn ? <StatusBadge status={status} /> : dayOff ? <StatusBadge status={status} /> : null}</div>
        </div>
        <div className="text-right">
          <div className="text-xs text-slate-500">Checked out</div>
          <div className="tabular text-2xl font-semibold text-navy-900">{p?.checkOut ? fmtTime(p.checkOut) : "—"}</div>
          <div className="mt-1 text-xs text-slate-500">Shift ends {fmtTime(end)}</div>
        </div>
      </div>
      <div className="mt-4 text-xs text-slate-500">Worked today: <span className="tabular font-medium text-navy-800">{fmtHours(worked) === "—" ? "0h 00m" : fmtHours(worked)}</span></div>
      <div className="mt-4">
        {!p?.checkIn ? (
          <Button className="w-full !py-2.5" onClick={() => hr.checkIn(employeeId)} disabled={dayOff}>
            <LogIn size={16} /> {dayOff ? "No check-in needed today" : "Check in"}
          </Button>
        ) : !p.checkOut ? (
          <>
            <Button variant="secondary" className="w-full !py-2.5" onClick={() => hr.checkOut(employeeId)}><LogOut size={16} /> Check out</Button>
            {early && <p className="mt-1.5 text-center text-xs text-amber-600">Before {fmtTime(end)} – this will count as an early check-out.</p>}
          </>
        ) : (
          <div className="flex items-center justify-center gap-2 rounded-lg bg-emerald-50 py-2.5 text-sm font-medium text-emerald-700"><CheckCircle2 size={16} /> Day complete</div>
        )}
      </div>
    </Card>
  );
}

/**
 * One-line check-in / check-out bar for managers (Admin, Super Admin) on their
 * dashboard and at the top of the Attendance page, so they mark their own attendance too.
 */
export function CheckInBar({ hr, employeeId, now }: { hr: HR; employeeId: string; now: Date }) {
  const p = hr.punchOf(employeeId, hr.today);
  const status = hr.statusOf(employeeId, hr.today);
  const end = `${String(OFFICE_POLICY.shiftEnd.h).padStart(2, "0")}:${String(OFFICE_POLICY.shiftEnd.m).padStart(2, "0")}`;
  const nowHm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const dayOff = status === "holiday" || status === "off" || status === "leave";
  const early = p?.checkIn && !p.checkOut && minutesOf(nowHm) < minutesOf(end);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-navy-100/70 bg-white px-4 py-3 print:hidden">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><LogIn size={16} /></span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-bold text-navy-900">My attendance today</div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>In: <b className="tabular text-navy-900">{p?.checkIn ? fmtTime(p.checkIn) : "—"}</b></span>
          <span>Out: <b className="tabular text-navy-900">{p?.checkOut ? fmtTime(p.checkOut) : "—"}</b></span>
          {(p?.checkIn || dayOff) && <StatusBadge status={status} />}
          {early && <span className="text-amber-600">Leaving before {fmtTime(end)} counts as early</span>}
        </div>
      </div>
      {!p?.checkIn ? (
        <Button onClick={() => hr.checkIn(employeeId)} disabled={dayOff}><LogIn size={15} /> {dayOff ? "Day off" : "Check in"}</Button>
      ) : !p.checkOut ? (
        <Button variant="secondary" onClick={() => hr.checkOut(employeeId)}><LogOut size={15} /> Check out</Button>
      ) : (
        <span className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-[13px] font-medium text-emerald-700"><CheckCircle2 size={15} /> Day complete</span>
      )}
    </div>
  );
}

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function MonthCalendar({ hr, employeeId }: { hr: HR; employeeId: string }) {
  const t = parseYmd(hr.today);
  const [ym, setYm] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const days = monthDays(ym.y, ym.m);
  const lead = (parseYmd(days[0]).getDay() + 6) % 7; // Monday first
  const shift = (n: number) => { const d = new Date(ym.y, ym.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }); };
  const isCurrent = ym.y === t.getFullYear() && ym.m === t.getMonth();
  const statuses = days.map((d) => hr.statusOf(employeeId, d));
  const c = (s: DayStatus) => statuses.filter((x, i) => x === s && !(days[i] === hr.today && s === "absent")).length;

  return (
    <Card>
      <div className="mb-4 flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={14} /></Button>
        <span className="w-36 text-center text-sm font-semibold text-navy-800">{new Date(ym.y, ym.m).toLocaleDateString("en-PK", { month: "long", year: "numeric" })}</span>
        <Button variant="secondary" size="sm" disabled={isCurrent} onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={14} /></Button>
      </div>
      <div className="mb-4 grid grid-cols-4 gap-2 text-center">
        {([["present", "Present"], ["late", "Late"], ["absent", "Absent"], ["leave", "Leave"]] as const).map(([s, l]) => (
          <div key={s} className="rounded-lg bg-slate-50 py-2">
            <div className="text-[11px] text-slate-500">{l}</div>
            <div className="tabular text-lg font-semibold text-navy-900">{c(s)}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WEEK.map((w) => <div key={w} className="pb-1 text-[11px] font-medium text-slate-400">{w}</div>)}
        {Array.from({ length: lead }).map((_, i) => <div key={`x${i}`} />)}
        {days.map((d, i) => {
          const s = d === hr.today && statuses[i] === "absent" ? "upcoming" : statuses[i];
          const p = hr.punchOf(employeeId, d);
          const holiday = hr.holidays.find((h) => h.date === d);
          return (
            <div
              key={d}
              title={holiday ? holiday.name : p?.checkIn ? `In ${fmtTime(p.checkIn)} · Out ${fmtTime(p.checkOut)}` : STATUS_META[s].label}
              className={`flex h-11 flex-col items-center justify-center rounded-lg text-xs sm:h-14 ${STATUS_META[s].cell} ${d === hr.today ? "ring-2 ring-slate-900 ring-offset-1" : ""}`}
            >
              <span className="font-semibold">{parseYmd(d).getDate()}</span>
              {p?.checkIn && <span className="hidden text-[9px] opacity-90 sm:block">{p.checkIn}</span>}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
        {(["present", "late", "absent", "leave", "holiday", "off"] as DayStatus[]).map((s) => (
          <span key={s} className="flex items-center gap-1"><span className={`h-2.5 w-2.5 rounded-sm ${STATUS_META[s].cell}`} />{STATUS_META[s].label}</span>
        ))}
      </div>
    </Card>
  );
}

const LEAVE_TYPES: LeaveType[] = ["Casual", "Sick", "Annual", "Short Leave"];

export function MyAttendance({ hr, employeeId }: { hr: HR; employeeId: string }) {
  const { now } = useRole();
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [corrOpen, setCorrOpen] = useState(false);
  const [flash, setFlash] = useState("");
  const [lv, setLv] = useState({ type: "Casual" as LeaveType, from: hr.today, to: hr.today, start: "15:30", end: "17:30", reason: "" });
  useQueryAction("leave", () => setLeaveOpen(true));
  useQueryAction("fix", () => setCorrOpen(true));
  const [cr, setCr] = useState({ date: addDays(hr.today, -1), checkIn: "", checkOut: "", reason: "" });
  if (!now) return null;
  const year = now.getFullYear();

  const myLeaves = hr.leaves.filter((l) => l.employeeId === employeeId);
  const myCorr = hr.corrections.filter((c) => c.employeeId === employeeId);
  const upcomingHolidays = hr.holidays.filter((h) => h.date >= hr.today).slice(0, 4);

  // Leave validation
  const days = lv.type === "Short Leave" ? 0 : leaveDays(hr, { ...lv, id: "", employeeId, submittedAt: "", stage: "pending_admin", path: [], trail: [], hours: "" });
  const remaining = lv.type === "Short Leave" ? Infinity : OFFICE_POLICY.leaveEntitlement[lv.type] - hr.leaveUsed(employeeId, lv.type, year);
  const leaveErr =
    lv.type !== "Short Leave" && lv.to < lv.from ? "End date is before start date"
    : lv.type !== "Sick" && lv.from < hr.today ? "Only sick leave can be for a past date"
    : lv.type === "Short Leave" && lv.end <= lv.start ? "End time must be after start time"
    : lv.type !== "Short Leave" && days === 0 ? "These dates are all Sundays or holidays"
    : days > remaining ? `Only ${remaining} ${lv.type.toLowerCase()} days left this year`
    : "";

  // Correction validation
  const recorded = hr.punchOf(employeeId, cr.date);
  const corrErr =
    !cr.date || cr.date > hr.today ? "Pick today or a past date"
    : !cr.checkIn && !cr.checkOut ? "Enter the check-in or check-out time to correct"
    : cr.checkIn && cr.checkOut && cr.checkOut <= cr.checkIn ? "Check out must be after check in"
    : "";

  return (
    <>
      {flash && <div className="mb-4 rounded-lg bg-emerald-50 px-4 py-2 text-[13px] text-emerald-800">{flash}</div>}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4">
          <CheckInCard hr={hr} employeeId={employeeId} now={now} />
          <Card title={`Leave balance ${year}`}>
            {(["Casual", "Sick", "Annual"] as const).map((t) => {
              const used = hr.leaveUsed(employeeId, t, year);
              const total = OFFICE_POLICY.leaveEntitlement[t];
              return (
                <div key={t} className="mb-3 last:mb-0">
                  <div className="mb-1 flex justify-between text-[13px]"><span className="text-slate-700">{t}</span><span className="tabular text-slate-500">{total - used} of {total} left</span></div>
                  <div className="h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${((total - used) / total) * 100}%` }} /></div>
                </div>
              );
            })}
            <div className="mt-4 flex gap-2">
              <Button className="flex-1" onClick={() => setLeaveOpen(true)}><CalendarPlus size={14} /> Apply for leave</Button>
              <Button variant="secondary" className="flex-1" onClick={() => setCorrOpen(true)}><Wrench size={14} /> Fix a punch</Button>
            </div>
            <Link href={`/hrm/attendance/report/${employeeId}`} className="mt-2 flex items-center justify-center gap-1.5 rounded-xl py-2 text-[13px] font-semibold text-brand-700 hover:bg-brand-50">
              <Printer size={14} /> Print my monthly report
            </Link>
          </Card>
        </div>
        <div className="xl:col-span-2"><MonthCalendar hr={hr} employeeId={employeeId} /></div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="My leave requests">
          {myLeaves.length === 0 ? <Empty>No leave requests</Empty> : (
            <ul className="divide-y divide-navy-50">
              {myLeaves.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-navy-800">{l.type}</div>
                    <div className="truncate text-xs text-slate-500">
                      {l.type === "Short Leave" ? `${fmtDate(l.from)} · ${l.hours}` : `${fmtDate(l.from)}${l.to !== l.from ? ` – ${fmtDate(l.to)}` : ""}`} · {l.reason}
                    </div>
                    <div className="mt-1"><ApprovalTrail path={l.path} trail={l.trail} stage={l.stage} nameOf={hr.nameOf} /></div>
                  </div>
                  <StageBadge stage={l.stage} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="My correction requests">
          {myCorr.length === 0 ? <Empty>No correction requests</Empty> : (
            <ul className="divide-y divide-navy-50">
              {myCorr.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-navy-800">{fmtDate(c.date, { weekday: "short", day: "numeric", month: "short" })}</div>
                    <div className="truncate text-xs text-slate-500">
                      {c.checkIn && `In ${fmtTime(c.checkIn)} `}{c.checkOut && `Out ${fmtTime(c.checkOut)}`} · {c.reason}
                    </div>
                  </div>
                  <StageBadge stage={c.stage} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Upcoming holidays">
          {upcomingHolidays.length === 0 ? <Empty>None announced</Empty> : (
            <ul className="divide-y divide-navy-50">
              {upcomingHolidays.map((h) => (
                <li key={h.date} className="flex justify-between py-2.5 text-[13px]">
                  <span className="font-medium text-navy-800">{h.name}</span>
                  <span className="text-slate-500">{fmtDate(h.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {leaveOpen && (
        <Modal
          title="Apply for leave"
          onClose={() => setLeaveOpen(false)}
          footer={<>
            <Button variant="secondary" onClick={() => setLeaveOpen(false)}>Cancel</Button>
            <Button disabled={!!leaveErr || !lv.reason.trim()} onClick={() => {
              hr.applyLeave({
                employeeId, type: lv.type, from: lv.from, to: lv.type === "Short Leave" ? lv.from : lv.to,
                hours: lv.type === "Short Leave" ? `${lv.start}–${lv.end}` : undefined, reason: lv.reason.trim(),
              });
              setLeaveOpen(false); setFlash("Leave request sent to Admin for approval");
              setLv({ ...lv, reason: "" });
            }}>Submit request</Button>
          </>}
        >
          <div className="space-y-3">
            <Field label="Leave type"><Select value={lv.type} onChange={(e) => setLv({ ...lv, type: e.target.value as LeaveType })} options={LEAVE_TYPES} /></Field>
            {lv.type === "Short Leave" ? (
              <div className="grid grid-cols-3 gap-3">
                <Field label="Date"><Input type="date" value={lv.from} min={hr.today} onChange={(e) => setLv({ ...lv, from: e.target.value })} /></Field>
                <Field label="From"><Input type="time" value={lv.start} onChange={(e) => setLv({ ...lv, start: e.target.value })} /></Field>
                <Field label="To"><Input type="time" value={lv.end} onChange={(e) => setLv({ ...lv, end: e.target.value })} /></Field>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Field label="From"><Input type="date" value={lv.from} onChange={(e) => setLv({ ...lv, from: e.target.value, to: e.target.value > lv.to ? e.target.value : lv.to })} /></Field>
                <Field label="To"><Input type="date" value={lv.to} min={lv.from} onChange={(e) => setLv({ ...lv, to: e.target.value })} /></Field>
              </div>
            )}
            {lv.type !== "Short Leave" && !leaveErr && (
              <div className="text-xs text-slate-500">{days} working day{days === 1 ? "" : "s"} (Sundays and holidays not counted) · {remaining} {lv.type.toLowerCase()} days left</div>
            )}
            {leaveErr && <div className="text-xs text-rose-600">{leaveErr}</div>}
            <Field label="Reason"><Textarea rows={2} value={lv.reason} onChange={(e) => setLv({ ...lv, reason: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {corrOpen && (
        <Modal
          title="Request attendance correction"
          onClose={() => setCorrOpen(false)}
          footer={<>
            <Button variant="secondary" onClick={() => setCorrOpen(false)}>Cancel</Button>
            <Button disabled={!!corrErr || !cr.reason.trim()} onClick={() => {
              hr.requestCorrection({ employeeId, date: cr.date, checkIn: cr.checkIn || undefined, checkOut: cr.checkOut || undefined, reason: cr.reason.trim() });
              setCorrOpen(false); setFlash("Correction request sent to Admin");
              setCr({ date: addDays(hr.today, -1), checkIn: "", checkOut: "", reason: "" });
            }}>Submit request</Button>
          </>}
        >
          <div className="space-y-3">
            <Field label="Date"><Input type="date" value={cr.date} max={hr.today} onChange={(e) => setCr({ ...cr, date: e.target.value })} /></Field>
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Recorded: in <b>{fmtTime(recorded?.checkIn)}</b>, out <b>{fmtTime(recorded?.checkOut)}</b>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Correct check in"><Input type="time" value={cr.checkIn} onChange={(e) => setCr({ ...cr, checkIn: e.target.value })} /></Field>
              <Field label="Correct check out"><Input type="time" value={cr.checkOut} onChange={(e) => setCr({ ...cr, checkOut: e.target.value })} /></Field>
            </div>
            <p className="text-xs text-slate-500">Leave a time empty to keep what was recorded.</p>
            {corrErr && <div className="text-xs text-rose-600">{corrErr}</div>}
            <Field label="Reason"><Textarea rows={2} value={cr.reason} placeholder="e.g. Forgot to check out" onChange={(e) => setCr({ ...cr, reason: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}

