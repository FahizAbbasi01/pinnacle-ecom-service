"use client";

import { useState } from "react";
import { LogIn, LogOut, Phone, MessageCircle, Megaphone, CheckCircle2, UserPlus } from "lucide-react";
import {
  CURRENT_EMPLOYEE_ID, getAttendanceToday, getApprovals, getFollowUpsToday, getNotices,
  getOpenTickets, getTasks, getVisitorsToday, getProjects,
} from "@/lib/data";
import type { Task } from "@/lib/types";
import { isLate, OFFICE_POLICY } from "@/lib/policy";
import { countdown, dateShort, time } from "@/lib/format";
import { Badge, Card, Empty, PageHeader, Progress } from "../ui";
import { TicketList } from "../widgets";

export function EmployeeDashboard({ now }: { now: Date }) {
  const me = CURRENT_EMPLOYEE_ID;
  const todayRecord = getAttendanceToday(now).find((r) => r.employeeId === me);
  const [checkIn, setCheckIn] = useState<Date | undefined>(todayRecord?.checkIn);
  const [checkOut, setCheckOut] = useState<Date | undefined>(todayRecord?.checkOut);
  const [tasks, setTasks] = useState<Task[]>(getTasks(now).filter((t) => t.assigneeId === me));

  const followUps = getFollowUpsToday(now).filter((f) => f.agentId === me);
  const tickets = getOpenTickets(now).filter((t) => t.assigneeId === me);
  const visitors = getVisitorsToday(now).filter((v) => v.meetToId === me);
  const projects = getProjects(now).filter((p) => p.officerId === me);
  const requests = getApprovals(now).filter((a) => a.requesterId === me);
  const notices = getNotices(now);

  const shiftEnd = new Date(now);
  shiftEnd.setHours(OFFICE_POLICY.shiftEnd.h, OFFICE_POLICY.shiftEnd.m, 0, 0);
  const worked = checkIn ? ((checkOut ?? now).getTime() - checkIn.getTime()) / 3600_000 : 0;

  const cycle = (id: string) =>
    setTasks((ts) =>
      ts.map((t) =>
        t.id === id
          ? { ...t, status: t.status === "pending" ? "in_progress" : t.status === "in_progress" ? "completed" : "pending" }
          : t,
      ),
    );

  const statusBadge = { pending: ["gray", "Pending"], in_progress: ["blue", "In progress"], completed: ["green", "Completed"] } as const;
  const stageBadge = { pending_l1: ["amber", "Pending"], pending_l2: ["amber", "With Super Admin"], approved: ["green", "Approved"], rejected: ["red", "Rejected"] } as const;

  return (
    <>
      <PageHeader title="Good day, Bilal" subtitle="My day · Sales Officer" />

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Check in / out */}
        <Card title="My attendance today">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-500">Checked in</div>
              <div className="tabular text-2xl font-semibold text-slate-900">{checkIn ? time(checkIn) : "—"}</div>
              {checkIn && (
                <div className="mt-1">{isLate(checkIn) ? <Badge color="amber">Late</Badge> : <Badge color="green">On time</Badge>}</div>
              )}
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Checked out</div>
              <div className="tabular text-2xl font-semibold text-slate-900">{checkOut ? time(checkOut) : "—"}</div>
              <div className="mt-1 text-xs text-slate-500">Shift ends {time(shiftEnd)}</div>
            </div>
          </div>
          <div className="mt-4 text-xs text-slate-500">
            Worked today: <span className="tabular font-medium text-slate-800">{Math.floor(worked)}h {Math.round((worked % 1) * 60)}m</span>
          </div>
          <div className="mt-4">
            {!checkIn ? (
              <button onClick={() => setCheckIn(new Date())} className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700">
                <LogIn size={16} /> Check in
              </button>
            ) : !checkOut ? (
              <button onClick={() => setCheckOut(new Date())} className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <LogOut size={16} /> Check out
              </button>
            ) : (
              <div className="flex items-center justify-center gap-2 rounded-lg bg-emerald-50 py-2.5 text-sm font-medium text-emerald-700">
                <CheckCircle2 size={16} /> Day complete
              </div>
            )}
          </div>
        </Card>

        {/* Tasks */}
        <Card title="My tasks & targets" className="xl:col-span-2" action={{ label: "All tasks", href: "/hrm/tasks" }}>
          <ul className="divide-y divide-slate-100">
            {tasks.map((t) => {
              const overdue = t.status !== "completed" && t.dueAt < now;
              const [c, label] = statusBadge[t.status];
              return (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-[13px] font-medium ${t.status === "completed" ? "text-slate-400 line-through" : "text-slate-800"}`}>{t.title}</div>
                    <div className={`text-xs ${overdue ? "font-medium text-rose-600" : "text-slate-500"}`}>
                      {overdue ? "Overdue · " : "Due "}
                      {dateShort(t.dueAt)} {time(t.dueAt)}
                    </div>
                  </div>
                  <button onClick={() => cycle(t.id)} title="Click to change status">
                    <Badge color={c}>{label}</Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Today's follow-ups" action={{ label: "My leads", href: "/crm/leads" }}>
          {followUps.length === 0 ? <Empty>No follow-ups today</Empty> : (
            <ul className="divide-y divide-slate-100">
              {followUps.map((f) => {
                const cd = countdown(f.dueAt, now);
                return (
                  <li key={f.id} className="flex items-center gap-3 py-2.5">
                    <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
                      {f.channel === "Call" ? <Phone size={13} /> : <MessageCircle size={13} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-[13px] font-medium ${f.done ? "text-slate-400 line-through" : "text-slate-800"}`}>{f.clientName}</div>
                      <div className="text-xs text-slate-500">{f.attempt === 1 ? "1st contact" : f.attempt === 2 ? "2nd contact" : `Follow-up #${f.attempt}`} · {f.channel}</div>
                    </div>
                    <span className={`tabular text-xs ${f.done ? "text-emerald-600" : cd.overdue ? "font-medium text-rose-600" : "text-slate-600"}`}>
                      {f.done ? "Done" : time(f.dueAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="My assigned tickets" action={{ label: "My tickets", href: "/crm/complaints" }}>
          <TicketList tickets={tickets} now={now} showAssignee={false} />
        </Card>

        <Card title="Notifications">
          <ul className="space-y-3">
            {notices.map((n) => (
              <li key={n.id} className="flex gap-3 text-[13px]">
                <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
                  {n.kind === "announcement" ? <Megaphone size={13} /> : n.kind === "approval" ? <CheckCircle2 size={13} /> : <UserPlus size={13} />}
                </div>
                <div>
                  <div className="text-slate-800">{n.text}</div>
                  <div className="text-xs text-slate-400">{dateShort(n.at)} · {time(n.at)}</div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="My projects" action={{ label: "Projects", href: "/hrm/projects" }}>
          <ul className="space-y-3">
            {projects.map((p) => (
              <li key={p.id}>
                <div className="flex justify-between text-[13px]">
                  <span className="font-medium text-slate-800">{p.client}</span>
                  <span className="tabular text-slate-600">{p.progress}%</span>
                </div>
                <div className="mb-1 text-xs text-slate-500">{p.name} · due {dateShort(p.deadline)}</div>
                <Progress value={p.progress} tone={p.status === "at_risk" ? "amber" : "brand"} />
              </li>
            ))}
          </ul>
        </Card>

        <Card title="My requests" action={{ label: "All requests", href: "/hrm/approvals" }}>
          <ul className="divide-y divide-slate-100">
            {requests.map((r) => {
              const [c, label] = stageBadge[r.stage];
              return (
                <li key={r.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-slate-800">{r.kind}</div>
                    <div className="truncate text-xs text-slate-500">{r.detail}</div>
                  </div>
                  <Badge color={c}>{label}</Badge>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="Visitors for me today" action={{ label: "Visitors", href: "/crm/visitors" }}>
          {visitors.length === 0 ? <Empty>No visitors</Empty> : (
            <ul className="divide-y divide-slate-100">
              {visitors.map((v) => (
                <li key={v.id} className="py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium text-slate-800">{v.name}</span>
                    {v.timeOut ? <Badge>Left</Badge> : <Badge color="green">Waiting / inside</Badge>}
                  </div>
                  <div className="text-xs text-slate-500">{v.purpose} · arrived {time(v.timeIn)}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
