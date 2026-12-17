"use client";

import { QuickActions } from "../quick-actions";
import { RequestsCard } from "../requests/widget";
import { PendingStrip } from "../billing/pending-strip";
import { NoticesCard } from "../billing/notices-card";
import { useBilling } from "../billing-store";
import { totalsOf } from "@/lib/billing-types";
import { parseYmd, ymd } from "@/lib/dates";
import { CheckInBar } from "../hr/attendance-self";
import { Target, AlertTriangle, FolderKanban, Wallet } from "lucide-react";
import {
  getAttendanceToday, getApprovals, getFinance, getLeads, getOpenTickets, getProjects, employeeName,
} from "@/lib/data";
import type { LeadSource } from "@/lib/types";
import { nextPayrollDate } from "@/lib/policy";
import { dateShort, greeting, pkrShort } from "@/lib/format";
import { Badge, BarList, Card, Hero, HeroStat, Progress, Stat } from "../ui";
import { ApprovalList, AttendanceSnapshot, RevenueTrend, TicketList, withSla } from "../widgets";
import { useHR } from "../hr-store";
import { useRole } from "../role-context";
import { useCRM } from "../crm-store";
import { crmLeads, crmOpenTickets } from "../crm/dashboard-feed";
import { approvalsFeed, decideFromFeed, todayAttendance } from "../hr/dashboard-feed";
import { useOps } from "../ops-store";

export function SuperAdminDashboard({ now }: { now: Date }) {
  const hr = useHR();
  const billing = useBilling();
  const r = useRole();
  const who = { id: r.me, panel: r.role, canApprove: r.canApprove };
  const first = (hr?.nameOf(r.me) ?? "").split(" ")[0];
  const crm = useCRM();
  const ops = useOps();
  const finance = getFinance(now);
  const leads = crm ? crmLeads(crm) : getLeads(now);
  const tickets = crm ? crmOpenTickets(crm) : getOpenTickets(now);
  const attendance = hr ? todayAttendance(hr) : getAttendanceToday(now);
  const projects = ops?.projects ?? getProjects(now);
  const approvals = (hr ? approvalsFeed(hr, now, who) : getApprovals(now)).filter((a) => a.mine);

  const sources: LeadSource[] = ["Social Media", "Website", "Manual", "Other"];
  const converted = leads.filter((l) => l.status === "converted").length;
  const conversion = Math.round((converted / leads.length) * 100);
  const breached = withSla(tickets, now, crm?.sla).filter((t) => t.cd.overdue);
  // Live billing figures once there are invoices; the 6-month chart still uses sample history.
  const month = ymd(now).slice(0, 7);
  const liveInv = (billing?.docs ?? []).filter((d) => d.kind === "invoice" && d.status !== "cancelled");
  const invoiced = billing ? liveInv.filter((d) => d.date.startsWith(month)).reduce((s, d) => s + totalsOf(d).total, 0) : finance.invoiced;
  const received = billing ? liveInv.flatMap((d) => d.payments).filter((p) => p.date.startsWith(month)).reduce((s, p) => s + p.amount, 0) : finance.received;
  const owing = liveInv.filter((d) => totalsOf(d).balance > 0);
  const pendingDues = billing ? owing.reduce((s, d) => s + totalsOf(d).balance, 0) : finance.pendingDues;
  const owingClients = new Set(owing.map((d) => d.customer.phone)).size;
  const collection = invoiced ? Math.round((received / invoiced) * 100) : 0;
  const monthlyExpenses = ops
    ? ops.expenses.filter((e) => e.stage === "approved" && e.date.startsWith(month)).reduce((s, e) => s + e.amount, 0)
    : finance.expenses;
  const expenseLimit = ops?.expenseSettings.monthlyLimit ?? finance.expenseLimit;
  const expensePct = expenseLimit ? Math.round((monthlyExpenses / expenseLimit) * 100) : 0;
  const activeProjects = projects.filter((p) => p.status !== "completed");
  const payroll = nextPayrollDate(now);

  const projectTone = { on_track: "green", at_risk: "amber", delayed: "red", pending_closure: "blue", completed: "gray" } as const;
  const projectLabel = { on_track: "On track", at_risk: "At risk", delayed: "Delayed", pending_closure: "Closure pending", completed: "Completed" };

  return (
    <>
      <Hero
        title={`${greeting(now)}, ${first}`}
        subtitle={`Company overview · ${finance.month}`}
        right={<span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold ring-1 ring-white/15"><Wallet size={12} /> Payroll run {dateShort(payroll)}</span>}
      >
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
          <HeroStat label="Invoiced this month" value={pkrShort(invoiced)} hint={`${liveInv.filter((d) => d.date.startsWith(month)).length} invoices`} />
          <HeroStat label="Payments received" value={pkrShort(received)} hint={invoiced ? `${collection}% of this month` : "This month"} />
          <HeroStat label="Pending recoveries" value={pkrShort(pendingDues)} hint={`From ${owingClients} client${owingClients === 1 ? "" : "s"}`} />
          <HeroStat label="Monthly expenses" value={pkrShort(monthlyExpenses)} hint={`${expensePct}% of ${pkrShort(expenseLimit)} limit`} />
        </div>
      </Hero>

      {hr && <CheckInBar hr={hr} employeeId={r.me} now={now} />}
      <QuickActions />
      <PendingStrip />
      <RequestsCard />
      <NoticesCard className="mb-5" />

      {breached.length > 0 && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-800">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div>
            <span className="font-semibold">{breached.length} complaints are late (past their deadline):</span>{" "}
            {breached.map((t) => `${t.id} (${t.customerName}, ${employeeName(t.assigneeId)})`).join(" · ")}
          </div>
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Invoiced vs received (6 months)" className="xl:col-span-2" action={{ label: "Invoices", href: "/crm/invoices" }}>
          <RevenueTrend finance={finance} />
        </Card>

        <Card title="CRM pipeline" action={{ label: "Leads", href: "/crm/leads" }}>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div>
              <div className="text-xs text-slate-500">Total leads</div>
              <div className="tabular text-2xl font-semibold">{leads.length}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Conversion rate</div>
              <div className="tabular text-2xl font-semibold">{conversion}%</div>
            </div>
          </div>
          <BarList
            rows={sources.map((s) => {
              const n = leads.filter((l) => l.source === s).length;
              return { label: s, value: n, sub: `${Math.round((n / leads.length) * 100)}%` };
            })}
          />
        </Card>
      </div>

      {/* HRM & operations */}
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Today's attendance" action={{ label: "Attendance", href: "/hrm/attendance" }}>
          <AttendanceSnapshot records={attendance} />
        </Card>

        <Card title={`Active projects (${activeProjects.length})`} action={{ label: "Projects", href: "/hrm/projects" }}>
          <ul className="space-y-3">
            {activeProjects.map((p) => (
              <li key={p.id}>
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="truncate font-medium text-navy-800">{p.client}</span>
                  <Badge color={projectTone[p.status]}>{projectLabel[p.status]}</Badge>
                </div>
                <div className="mb-1 text-xs text-slate-500">{p.name} · due {dateShort(typeof p.deadline === "string" ? parseYmd(p.deadline) : p.deadline)}</div>
                <Progress value={p.progress} tone={p.status === "delayed" ? "red" : p.status === "at_risk" ? "amber" : "brand"} />
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Complaints – nearest deadline first" action={{ label: "All tickets", href: "/crm/complaints" }}>
          <TicketList tickets={tickets} now={now} limit={5} />
        </Card>
      </div>

      <div className="mt-4">
        <Card title={`Pending final approvals (${approvals.length})`} action={{ label: "Approvals hub", href: "/hrm/approvals" }}>
          <ApprovalList items={approvals} actionLabel="Approve" onDecide={(id, d) => !!hr && decideFromFeed(hr, id, d, r.me)} />
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Open complaints" value={String(tickets.length)} icon={AlertTriangle} hint={`${breached.length} late`} tone={breached.length ? "bad" : "good"} />
        <Stat label="Converted this month" value={String(converted)} icon={Target} />
        <Stat label="Projects delayed" value={String(projects.filter((p) => p.status === "delayed").length)} icon={FolderKanban} tone="bad" hint="Needs attention" />
        <Stat label="Approvals waiting" value={String(approvals.length)} icon={Wallet} hint="Forwarded by Admin" />
      </div>
    </>
  );
}
