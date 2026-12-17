"use client";

import { QuickActions } from "../quick-actions";
import { RequestsCard } from "../requests/widget";
import { NoticesCard } from "../billing/notices-card";
import { MySalaryCard } from "../payroll/my-salary";
import { Phone, MessageCircle, Megaphone, CheckCircle2, UserPlus } from "lucide-react";
import {
  getApprovals, getFollowUpsToday,
  getOpenTickets, getTasks, getVisitorsToday, getProjects,
} from "@/lib/data";
import { countdown, dateShort, greeting, time } from "@/lib/format";
import { Badge, Card, Empty, Hero, HeroStat, Progress } from "../ui";
import { fmtDt, fmtTime, parseDt, parseYmd } from "@/lib/dates";
import Link from "next/link";
import { OFFICE_POLICY, shiftText } from "@/lib/policy";
import { useRole } from "../role-context";
import { useOffice } from "../office-store";
import { ApprovalList } from "../widgets";
import { decideFromFeed } from "../hr/dashboard-feed";
import { TicketList } from "../widgets";
import { useHR } from "../hr-store";
import { useCRM } from "../crm-store";
import { crmFollowUpsToday, crmOpenTickets, crmVisitorsToday } from "../crm/dashboard-feed";
import { CheckInCard } from "../hr/attendance-self";
import { approvalsFeed } from "../hr/dashboard-feed";
import { useOps } from "../ops-store";

export function EmployeeDashboard({ now }: { now: Date }) {
  const r = useRole();
  const me = r.me;
  const hr = useHR();
  const office = useOffice();
  const who = { id: me, panel: r.role, canApprove: r.canApprove };
  const first = (hr?.nameOf(me) ?? "").split(" ")[0];
  const crm = useCRM();
  const ops = useOps();
  const myPunch = hr?.punchOf(me, hr.today);
  const tasks = ops
    ? ops.tasks
        .filter((t) => t.assigneeId === me)
        .map((t) => ({ id: t.id, title: t.title, assigneeId: t.assigneeId, dueAt: parseDt(t.dueAt), status: t.status }))
    : getTasks(now).filter((t) => t.assigneeId === me);

  const followUps = (crm ? crmFollowUpsToday(crm) : getFollowUpsToday(now)).filter((f) => f.agentId === me);
  const tickets = (crm ? crmOpenTickets(crm) : getOpenTickets(now)).filter((t) => t.assigneeId === me);
  const visitors = (crm ? crmVisitorsToday(crm) : getVisitorsToday(now)).filter((v) => v.meetToId === me);
  const projects = ops
    ? ops.projects.filter((p) => p.status !== "completed" && (p.officerId === me || p.teamIds.includes(me)))
    : getProjects(now).filter((p) => p.officerId === me);
  const feed = hr ? approvalsFeed(hr, now, who) : getApprovals(now);
  const requests = feed.filter((a) => a.requesterId === me).slice(0, 5);
  const toApprove = feed.filter((a) => a.mine);
  const notices = (office?.notifications ?? []).filter((n) => n.to === me || n.to === "all").slice(0, 5);

  const cycle = (id: string) => {
    const cur = tasks.find((t) => t.id === id);
    if (!cur || !ops) return;
    const next = cur.status === "pending" ? "in_progress" : cur.status === "in_progress" ? "completed" : "pending";
    ops.addTaskUpdate(id, me, `Status updated to ${next.replace("_", " ")}`, next);
  };

  const statusBadge = { pending: ["gray", "Pending"], in_progress: ["blue", "In progress"], completed: ["green", "Completed"] } as const;
  const stageBadge = {
    pending_l1: ["amber", "Pending"], pending_l2: ["amber", "With Super Admin"], pending_sup: ["amber", "With Supervisor"],
    pending_admin: ["amber", "With Admin"], pending_sa: ["amber", "With Super Admin"], approved: ["green", "Approved"], rejected: ["red", "Rejected"],
  } as const;

  return (
    <>
      <Hero title={`${greeting(now)}, ${first}`} subtitle={`My day · ${now.toLocaleDateString("en-PK", { weekday: "long", day: "numeric", month: "long" })}`}>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
          <HeroStat label="Checked in" value={myPunch?.checkIn ? fmtTime(myPunch.checkIn) : "Not yet"} hint={myPunch?.checkOut ? `Out ${fmtTime(myPunch.checkOut)}` : `Shift ${shiftText().split(",")[0]}`} />
          <HeroStat label="Open tasks" value={String(tasks.filter((t) => t.status !== "completed").length)} hint={`${tasks.filter((t) => t.status !== "completed" && t.dueAt < now).length} overdue`} />
          <HeroStat label="Follow-ups today" value={String(followUps.filter((f) => !f.done).length)} hint={`${followUps.filter((f) => f.done).length} done`} />
          <HeroStat label="Casual leave left" value={hr ? String(OFFICE_POLICY.leaveEntitlement.Casual - hr.leaveUsed(me, "Casual", now.getFullYear())) : "—"} hint={`of ${OFFICE_POLICY.leaveEntitlement.Casual} days`} />
        </div>
      </Hero>

      <QuickActions />
      <RequestsCard />
      <NoticesCard className="mb-5" />
      <MySalaryCard className="mb-5" limit={2} />

      {toApprove.length > 0 && (
        <Card title={`Waiting for your approval (${toApprove.length})`} className="mb-4" action={{ label: "All requests", href: "/hrm/attendance?tab=leaves" }}>
          <ApprovalList items={toApprove} actionLabel="Approve" onDecide={(id, d) => !!hr && decideFromFeed(hr, id, d, me)} />
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Check in / out */}
        {hr ? <CheckInCard hr={hr} employeeId={me} now={now} /> : <Card title="My attendance today"><div className="h-40" /></Card>}

        {/* Tasks */}
        <Card title="My tasks & targets" className="xl:col-span-2" action={{ label: "All tasks", href: "/hrm/tasks" }}>
          <ul className="divide-y divide-navy-50">
            {tasks.map((t) => {
              const overdue = t.status !== "completed" && t.dueAt < now;
              const [c, label] = statusBadge[t.status];
              return (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-[13px] font-medium ${t.status === "completed" ? "text-slate-400 line-through" : "text-navy-800"}`}>{t.title}</div>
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
          {notices.length === 0 ? <Empty>No notifications yet</Empty> : (
          <ul className="space-y-3">
            {notices.map((n) => (
              <li key={n.id}>
                <Link href={n.href} className="flex gap-3 text-[13px]">
                  <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
                    {n.kind === "visitor" ? <Megaphone size={13} /> : n.kind === "leave" || n.kind === "correction" ? <CheckCircle2 size={13} /> : <UserPlus size={13} />}
                  </div>
                  <div>
                    <div className="text-navy-800">{n.text}</div>
                    <div className="text-xs text-slate-400">{fmtDt(n.at, hr?.today)}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          )}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="My projects" action={{ label: "Projects", href: "/hrm/projects" }}>
          <ul className="space-y-3">
            {projects.map((p) => (
              <li key={p.id}>
                <div className="flex justify-between text-[13px]">
                  <span className="font-medium text-navy-800">{p.client}</span>
                  <span className="tabular text-slate-600">{p.progress}%</span>
                </div>
                <div className="mb-1 text-xs text-slate-500">{p.name} · due {dateShort(typeof p.deadline === "string" ? parseYmd(p.deadline) : p.deadline)}</div>
                <Progress value={p.progress} tone={p.status === "delayed" ? "red" : p.status === "at_risk" ? "amber" : "brand"} />
              </li>
            ))}
          </ul>
        </Card>

        <Card title="My requests" action={{ label: "All requests", href: "/hrm/approvals" }}>
          <ul className="divide-y divide-navy-50">
            {requests.map((r) => {
              const [c, label] = stageBadge[r.stage];
              return (
                <li key={r.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-navy-800">{r.kind}</div>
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
            <ul className="divide-y divide-navy-50">
              {visitors.map((v) => (
                <li key={v.id} className="py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium text-navy-800">{v.name}</span>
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
