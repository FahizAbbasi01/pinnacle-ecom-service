"use client";

import { QuickActions } from "../quick-actions";
import { RequestsCard } from "../requests/widget";
import { PendingStrip } from "../billing/pending-strip";
import { NoticesCard } from "../billing/notices-card";
import { MySalaryCard } from "../payroll/my-salary";
import { CheckInBar } from "../hr/attendance-self";
import { Phone, MessageCircle, Clock } from "lucide-react";
import {
  getAttendanceToday, getApprovals, getFollowUpsToday, getOpenTickets, getTasks, getVisitorsToday, employeeName,
} from "@/lib/data";
import { shiftText } from "@/lib/policy";
import { countdown, dateShort, greeting, time } from "@/lib/format";
import { Badge, Card, Empty, Hero, HeroStat } from "../ui";
import { ApprovalList, AttendanceSnapshot, NotInOfficeList, TicketList, withSla } from "../widgets";
import { useHR } from "../hr-store";
import { useRole } from "../role-context";
import { useCRM } from "../crm-store";
import { crmFollowUpsToday, crmOpenTickets, crmVisitorsToday } from "../crm/dashboard-feed";
import { approvalsFeed, decideFromFeed, todayAttendance } from "../hr/dashboard-feed";
import { useOps } from "../ops-store";
import { parseDt } from "@/lib/dates";

export function AdminDashboard({ now }: { now: Date }) {
  const hr = useHR();
  const r = useRole();
  const who = { id: r.me, panel: r.role, canApprove: r.canApprove };
  const first = (hr?.nameOf(r.me) ?? "").split(" ")[0];
  const crm = useCRM();
  const ops = useOps();
  const attendance = hr ? todayAttendance(hr) : getAttendanceToday(now);
  const followUps = crm ? crmFollowUpsToday(crm) : getFollowUpsToday(now);
  const tickets = crm ? crmOpenTickets(crm) : getOpenTickets(now);
  const visitors = crm ? crmVisitorsToday(crm) : getVisitorsToday(now);
  const approvals = (hr ? approvalsFeed(hr, now, who) : getApprovals(now)).filter((a) => a.mine);
  const overdueTasks = ops
    ? ops.tasks
        .filter((t) => t.status !== "completed" && parseDt(t.dueAt) < now)
        .map((t) => ({ id: t.id, title: t.title, assigneeId: t.assigneeId, dueAt: parseDt(t.dueAt) }))
    : getTasks(now).filter((t) => t.status !== "completed" && t.dueAt < now);

  const pendingFU = followUps.filter((f) => !f.done);
  const breached = withSla(tickets, now, crm?.sla).filter((t) => t.cd.overdue).length;
  const inside = visitors.filter((v) => !v.timeOut).length;
  const shift = shiftText();

  return (
    <>
      <Hero
        title={`${greeting(now)}, ${first}`}
        subtitle={`Daily operations · ${now.toLocaleDateString("en-PK", { weekday: "long", day: "numeric", month: "long" })}`}
        right={<span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/15"><Clock size={12} /> Shift {shift}</span>}
      >
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
          <HeroStat label="Follow-ups pending" value={String(pendingFU.length)} hint={`${followUps.length - pendingFU.length} done today`} />
          <HeroStat label="Open complaints" value={String(tickets.length)} hint={`${breached} late`} />
          <HeroStat label="Visitors today" value={String(visitors.length)} hint={`${inside} still inside`} />
          <HeroStat label="Your approvals" value={String(approvals.length)} hint={`${overdueTasks.length} overdue tasks`} />
        </div>
      </Hero>

      {hr && <CheckInBar hr={hr} employeeId={r.me} now={now} />}
      <QuickActions />
      <PendingStrip />
      <RequestsCard />
      <NoticesCard className="mb-5" />
      <MySalaryCard className="mb-5" limit={2} />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Daily attendance" action={{ label: "Attendance sheet", href: "/hrm/attendance" }}>
          <AttendanceSnapshot records={attendance} />
          <div className="mt-5 border-t border-navy-50 pt-3">
            <div className="mb-1 text-xs font-medium text-slate-500">Late, absent & on leave</div>
            <NotInOfficeList records={attendance} />
          </div>
        </Card>

        <Card title="Complaints – time left to fix" className="xl:col-span-2" action={{ label: "All tickets", href: "/crm/complaints" }}>
          <TicketList tickets={tickets} now={now} />
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Today's lead follow-ups" action={{ label: "Leads", href: "/crm/leads" }}>
          <ul className="divide-y divide-navy-50">
            {followUps.map((f) => {
              const cd = countdown(f.dueAt, now);
              return (
                <li key={f.id} className="flex items-center gap-3 py-2.5">
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
                    {f.channel === "Call" ? <Phone size={13} /> : <MessageCircle size={13} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-[13px] font-medium ${f.done ? "text-slate-400 line-through" : "text-navy-800"}`}>{f.clientName}</div>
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
          <ul className="divide-y divide-navy-50">
            {visitors.map((v) => (
              <li key={v.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium text-navy-800">{v.name}</span>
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
          <ApprovalList items={approvals} actionLabel="Approve" onDecide={(id, d) => !!hr && decideFromFeed(hr, id, d, r.me)} />
          <div className="mt-3 border-t border-navy-50 pt-3">
            <div className="mb-1 text-xs font-medium text-slate-500">Overdue tasks</div>
            {overdueTasks.length === 0 ? (
              <Empty>No overdue tasks</Empty>
            ) : (
              <ul className="divide-y divide-navy-50">
                {overdueTasks.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                    <div className="min-w-0">
                      <div className="truncate text-navy-800">{t.title}</div>
                      <div className="text-xs text-slate-500">{hr?.nameOf(t.assigneeId) ?? employeeName(t.assigneeId)}</div>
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
