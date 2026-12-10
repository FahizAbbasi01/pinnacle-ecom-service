"use client";

import { Phone, MessageCircle, Clock } from "lucide-react";
import {
  getAttendanceToday, getApprovals, getFollowUpsToday, getOpenTickets, getTasks, getVisitorsToday, employeeName,
} from "@/lib/data";
import { OFFICE_POLICY } from "@/lib/policy";
import { countdown, dateShort, time } from "@/lib/format";
import { Badge, Card, Empty, PageHeader, Stat } from "../ui";
import { ApprovalList, AttendanceSnapshot, NotInOfficeList, TicketList, withSla } from "../widgets";
import { useHR } from "../hr-store";
import { approvalsFeed, decideFromFeed, todayAttendance } from "../hr/dashboard-feed";

export function AdminDashboard({ now }: { now: Date }) {
  const hr = useHR();
  const attendance = hr ? todayAttendance(hr) : getAttendanceToday(now);
  const followUps = getFollowUpsToday(now);
  const tickets = getOpenTickets(now);
  const visitors = getVisitorsToday(now);
  const approvals = (hr ? approvalsFeed(hr, now) : getApprovals(now)).filter((a) => a.stage === "pending_l1");
  const overdueTasks = getTasks(now).filter((t) => t.status !== "completed" && t.dueAt < now);

  const pendingFU = followUps.filter((f) => !f.done);
  const breached = withSla(tickets, now).filter((t) => t.cd.overdue).length;
  const inside = visitors.filter((v) => !v.timeOut).length;
  const shift = `${OFFICE_POLICY.shiftStart.h}:00 AM – 5:30 PM, Mon–Sat`;

  return (
    <>
      <PageHeader
        title="Admin Dashboard"
        subtitle={`Daily operations · ${now.toLocaleDateString("en-PK", { weekday: "long", day: "numeric", month: "long" })}`}
        right={<Badge><Clock size={11} className="mr-1" /> Shift {shift}</Badge>}
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Follow-ups pending today" value={String(pendingFU.length)} hint={`${followUps.length - pendingFU.length} done`} />
        <Stat label="Open complaints & queries" value={String(tickets.length)} hint={`${breached} past SLA`} tone={breached ? "bad" : "good"} />
        <Stat label="Visitors today" value={String(visitors.length)} hint={`${inside} still inside`} />
        <Stat label="Waiting for your approval" value={String(approvals.length)} hint={`${overdueTasks.length} overdue tasks`} tone={overdueTasks.length ? "warn" : "default"} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Daily attendance" action={{ label: "Attendance sheet", href: "/hrm/attendance" }}>
          <AttendanceSnapshot records={attendance} />
          <div className="mt-5 border-t border-slate-100 pt-3">
            <div className="mb-1 text-xs font-medium text-slate-500">Late, absent & on leave</div>
            <NotInOfficeList records={attendance} />
          </div>
        </Card>

        <Card title="Complaints & queries (SLA timers)" className="xl:col-span-2" action={{ label: "All tickets", href: "/crm/complaints" }}>
          <TicketList tickets={tickets} now={now} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Today's lead follow-ups" action={{ label: "Leads", href: "/crm/leads" }}>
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
                    <div className="text-xs text-slate-500">
                      {f.attempt === 1 ? "1st contact" : f.attempt === 2 ? "2nd contact" : `Follow-up #${f.attempt}`} · {employeeName(f.agentId)}
                    </div>
                  </div>
                  <span className={`tabular text-xs ${f.done ? "text-emerald-600" : cd.overdue ? "font-medium text-rose-600" : "text-slate-600"}`}>
                    {f.done ? "Done" : time(f.dueAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="Today's visitors" action={{ label: "Visitor register", href: "/crm/visitors" }}>
          <ul className="divide-y divide-slate-100">
            {visitors.map((v) => (
              <li key={v.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium text-slate-800">{v.name}</span>
                  {v.timeOut ? <Badge>Left {time(v.timeOut)}</Badge> : <Badge color="green">Inside</Badge>}
                </div>
                <div className="text-xs text-slate-500">
                  {v.purpose} · meets {employeeName(v.meetToId)} · in {time(v.timeIn)}
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Approvals & alerts" action={{ label: "Approvals", href: "/hrm/approvals" }}>
          <ApprovalList items={approvals} actionLabel="Approve" allowForward onDecide={(id, d) => !!hr && decideFromFeed(hr, id, d, "Sana Malik")} />
          <div className="mt-3 border-t border-slate-100 pt-3">
            <div className="mb-1 text-xs font-medium text-slate-500">Overdue tasks</div>
            {overdueTasks.length === 0 ? (
              <Empty>No overdue tasks</Empty>
            ) : (
              <ul className="divide-y divide-slate-100">
                {overdueTasks.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                    <div className="min-w-0">
                      <div className="truncate text-slate-800">{t.title}</div>
                      <div className="text-xs text-slate-500">{employeeName(t.assigneeId)}</div>
                    </div>
                    <Badge color="red">Due {dateShort(t.dueAt)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
