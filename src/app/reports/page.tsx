"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, BadgeCheck, CalendarCheck, Download, FileText, Lock, MessageSquareWarning, Printer, Receipt, Target, Wallet } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useHR } from "@/components/hr-store";
import { useCRM } from "@/components/crm-store";
import { useBilling } from "@/components/billing-store";
import { usePayroll } from "@/components/payroll-store";
import { useOps } from "@/components/ops-store";
import { useActor, downloadCsv } from "@/components/crm/common";
import { Button, Loading, Select, Tabs } from "@/components/forms";
import { BarList, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { totalsOf } from "@/lib/billing-types";
import { lastDay, monthLabel, prevMonth } from "@/lib/payroll-types";
import { monthDays, ymd } from "@/lib/dates";
import { pkr, pkrShort } from "@/lib/format";

type Tab = "attendance" | "sales" | "support" | "billing" | "payroll" | "expenses";

/** Group and count: returns rows for BarList, biggest first. */
function count<T>(list: T[], key: (x: T) => string, value: (x: T) => number = () => 1) {
  const m = new Map<string, number>();
  for (const x of list) m.set(key(x), (m.get(key(x)) ?? 0) + value(x));
  return [...m.entries()].map(([label, v]) => ({ label, value: v })).sort((a, b) => b.value - a.value);
}

export default function ReportsPage() {
  const r = useRole();
  const hr = useHR();
  const crm = useCRM();
  const billing = useBilling();
  const payroll = usePayroll();
  const ops = useOps();
  const a = useActor();
  const [month, setMonth] = useState("");
  const [tab, setTab] = useState<Tab>("attendance");
  useEffect(() => { if (r.now && !month) setMonth(ymd(r.now).slice(0, 7)); }, [r.now, month]);

  const today = r.now ? ymd(r.now) : "";
  const scope = a.scope("reports");
  const team = useMemo(() => (hr?.employees ?? []).filter((e) => e.filingStatus === "Active" && (scope === "all" || (scope === "dept" ? e.department === a.myDept : e.id === a.me))), [hr, scope, a.myDept, a.me]);
  const teamIds = useMemo(() => new Set(team.map((e) => e.id)), [team]);

  if (!r.now || !hr || !crm || !month) return <Loading />;
  if (!a.can("reports")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to Reports.</div></Card>;

  const thisMonth = today.slice(0, 7);
  const months = Array.from({ length: 12 }, (_, i) => { let m = thisMonth; for (let k = 0; k < i; k++) m = prevMonth(m); return m; });
  const inMonth = (d: string) => d.startsWith(month);
  const upTo = lastDay(month) < today ? lastDay(month) : today;
  const finance = scope === "all";
  const tabs: { id: Tab; label: string }[] = [
    { id: "attendance", label: "Attendance" },
    { id: "sales", label: "Sales & leads" },
    { id: "support", label: "Support tickets" },
    ...(finance && billing ? [{ id: "billing" as Tab, label: "Billing" }] : []),
    ...(finance && r.seesSalary && payroll ? [{ id: "payroll" as Tab, label: "Payroll" }] : []),
    ...(finance && ops && a.can("hrm/expenses") ? [{ id: "expenses" as Tab, label: "Expenses" }] : []),
  ];
  const t: Tab = tabs.some((x) => x.id === tab) ? tab : "attendance";

  /* ── Attendance ── */
  const [y, m] = month.split("-").map(Number);
  const days = monthDays(y, m - 1).filter((d) => d <= upTo);
  const att = team.map((e) => {
    const c = { present: 0, late: 0, absent: 0, leave: 0 };
    for (const d of days) {
      const st = hr.statusOf(e.id, d);
      if (st === "present") c.present++;
      else if (st === "late") { c.present++; c.late++; }
      else if (st === "absent") c.absent++;
      else if (st === "leave") c.leave++;
    }
    return { e, ...c };
  });
  const workDays = att.reduce((s, x) => s + x.present + x.absent + x.leave, 0);
  const presentPct = workDays ? Math.round((att.reduce((s, x) => s + x.present, 0) / workDays) * 100) : 0;

  /* ── Sales ── */
  const leads = crm.leads.filter((l) => inMonth(l.createdAt) && teamIds.has(l.agentId));
  const converted = leads.filter((l) => l.status === "converted").length;
  const calls = crm.calls.filter((c) => inMonth(c.at) && teamIds.has(c.agentId));

  /* ── Support ── */
  const tickets = crm.tickets.filter((x) => inMonth(x.createdAt) && teamIds.has(x.assigneeId));
  const solved = tickets.filter((x) => x.status === "resolved" || x.status === "closed");
  const late = tickets.filter((x) => crm.isOverdue(x));
  const avgHours = solved.length ? Math.round(solved.reduce((s, x) => s + (x.resolvedAt ? (Date.parse(x.resolvedAt) - Date.parse(x.createdAt)) / 3600000 : 0), 0) / solved.length) : 0;

  /* ── Billing ── */
  const inv = (billing?.docs ?? []).filter((d) => d.kind === "invoice" && d.status !== "cancelled");
  const invMonth = inv.filter((d) => inMonth(d.date));
  const invoiced = invMonth.reduce((s, d) => s + totalsOf(d).total, 0);
  const pays = inv.flatMap((d) => d.payments.map((p) => ({ ...p, owner: d.ownerId }))).filter((p) => inMonth(p.date));
  const received = pays.reduce((s, p) => s + p.amount, 0);
  const outstanding = inv.reduce((s, d) => s + totalsOf(d).balance, 0);
  const quotes = (billing?.docs ?? []).filter((d) => d.kind === "quotation" && inMonth(d.date));

  /* ── Payroll ── */
  const prow = payroll && finance && r.seesSalary ? payroll.rowsFor(month) : [];
  const run = payroll?.run(month);

  /* ── Expenses ── */
  const exp = (ops?.expenses ?? []).filter((x) => inMonth(x.date) && x.stage !== "rejected");
  const expApproved = exp.filter((x) => x.stage === "approved");
  const expTotal = expApproved.reduce((s, x) => s + x.amount, 0);
  const limit = ops?.expenseSettings.monthlyLimit ?? 0;

  const csv = () => {
    const f = `${t}-report-${month}.csv`;
    if (t === "attendance") downloadCsv(f, ["Employee", "Department", "Present", "Late", "Absent", "Leave"], att.map((x) => [x.e.name, x.e.department, x.present, x.late, x.absent, x.leave]));
    if (t === "sales") downloadCsv(f, ["Lead", "Client", "Source", "Interest", "Agent", "Status", "Created"], leads.map((l) => [l.id, l.clientName, l.source, l.interest, a.nameOf(l.agentId), l.status, l.createdAt]));
    if (t === "support") downloadCsv(f, ["Ticket", "Type", "Priority", "Customer", "Assigned to", "Status", "Created", "Resolved"], tickets.map((x) => [x.id, x.type, x.priority, x.customerName, a.nameOf(x.assigneeId), x.status, x.createdAt, x.resolvedAt ?? ""]));
    if (t === "billing") downloadCsv(f, ["Invoice", "Date", "Client", "Responsible", "Total", "Paid", "Balance", "Status"], invMonth.map((d) => { const x = totalsOf(d); return [d.number, d.date, d.customer.name, a.nameOf(d.ownerId), x.total, x.paid, x.balance, d.status]; }));
    if (t === "payroll") downloadCsv(f, ["Employee", "Gross", "Deductions", "Net", "Approved"], prow.map((x) => [x.name, x.gross, x.totalDeductions, x.net, run?.emp[x.employeeId]?.approved ? "Yes" : "No"]));
    if (t === "expenses") downloadCsv(f, ["Date", "Title", "Category", "Amount", "Submitted by", "Status", "Paid"], exp.map((x) => [x.date, x.title, x.category, x.amount, a.nameOf(x.submittedById), x.stage, x.paid ? "Yes" : "No"]));
  };

  return (
    <>
      <PageHeader title="Reports" subtitle={`${scope === "all" ? "Whole office" : scope === "dept" ? `${a.myDept} department` : "Your own"} · ${monthLabel(month)}${month === thisMonth ? " (so far)" : ""}`}
        right={<div className="flex gap-2">
          <Select value={month} onChange={(e) => setMonth(e.target.value)} className="!w-44" options={months.map((x) => ({ value: x, label: monthLabel(x) }))} />
          <Button variant="secondary" onClick={csv}><Download size={15} /> CSV</Button>
          <Button variant="secondary" onClick={() => window.print()} data-keep><Printer size={15} /> Print</Button>
        </div>} />
      <Tabs<Tab> value={t} onChange={setTab} tabs={tabs} />

      {t === "attendance" && <>
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Attendance" value={`${presentPct}%`} icon={CalendarCheck} tone={presentPct >= 90 ? "good" : "warn"} hint={`${days.length} days counted`} />
          <Stat label="Late arrivals" value={String(att.reduce((s, x) => s + x.late, 0))} icon={AlertTriangle} tone="warn" />
          <Stat label="Absent days" value={String(att.reduce((s, x) => s + x.absent, 0))} icon={AlertTriangle} tone="bad" />
          <Stat label="Leave days" value={String(att.reduce((s, x) => s + x.leave, 0))} icon={CalendarCheck} color="sky" />
        </div>
        <div className="grid gap-4 xl:grid-cols-3">
          <Card title="Most late" ><BarList rows={att.filter((x) => x.late).sort((p, q) => q.late - p.late).slice(0, 8).map((x) => ({ label: x.e.name, value: x.late, sub: "days" }))} /></Card>
          <Card title="By employee" className="xl:col-span-2" bodyClass="p-0">
            <table className="w-full text-[13px]">
              <thead><tr className="border-b border-navy-100 bg-navy-50/60 text-left text-[11px] uppercase tracking-wider text-navy-700/70"><th className="px-4 py-2">Employee</th><th className="px-2 py-2 text-right">Present</th><th className="px-2 py-2 text-right">Late</th><th className="px-2 py-2 text-right">Absent</th><th className="px-4 py-2 text-right">Leave</th></tr></thead>
              <tbody className="divide-y divide-navy-50">
                {att.map((x) => <tr key={x.e.id}><td className="px-4 py-2"><b className="text-navy-900">{x.e.name}</b> <span className="text-xs text-slate-500">{x.e.department}</span></td><td className="tabular px-2 py-2 text-right">{x.present}</td><td className="tabular px-2 py-2 text-right text-amber-700">{x.late || "—"}</td><td className="tabular px-2 py-2 text-right text-rose-700">{x.absent || "—"}</td><td className="tabular px-4 py-2 text-right">{x.leave || "—"}</td></tr>)}
              </tbody>
            </table>
          </Card>
        </div>
      </>}

      {t === "sales" && <>
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="New leads" value={String(leads.length)} icon={Target} color="violet" />
          <Stat label="Converted" value={String(converted)} icon={BadgeCheck} tone="good" hint={leads.length ? `${Math.round((converted / leads.length) * 100)}% conversion` : "—"} />
          <Stat label="Lost" value={String(leads.filter((l) => l.status === "lost").length)} icon={AlertTriangle} tone="bad" />
          <Stat label="Calls & chats" value={String(calls.length)} icon={MessageSquareWarning} color="teal" />
        </div>
        {leads.length === 0 ? <Card><Empty>No leads this month</Empty></Card> : (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Where leads came from"><BarList rows={count(leads, (l) => l.source)} /></Card>
            <Card title="What they want"><BarList rows={count(leads, (l) => l.interest).slice(0, 8)} /></Card>
            <Card title="Leads by person"><BarList rows={count(leads, (l) => a.nameOf(l.agentId)).map((x) => ({ ...x, sub: `${leads.filter((l) => a.nameOf(l.agentId) === x.label && l.status === "converted").length} won` }))} /></Card>
          </div>
        )}
      </>}

      {t === "support" && <>
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="New tickets" value={String(tickets.length)} icon={MessageSquareWarning} color="rose" />
          <Stat label="Resolved" value={String(solved.length)} icon={BadgeCheck} tone="good" hint={tickets.length ? `${Math.round((solved.length / tickets.length) * 100)}%` : "—"} />
          <Stat label="Late now" value={String(late.length)} icon={AlertTriangle} tone={late.length ? "bad" : "good"} />
          <Stat label="Avg. time to resolve" value={solved.length ? `${avgHours} h` : "—"} icon={CalendarCheck} color="sky" />
        </div>
        {tickets.length === 0 ? <Card><Empty>No tickets this month</Empty></Card> : (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="By type"><BarList rows={count(tickets, (x) => x.type)} /></Card>
            <Card title="By priority"><BarList rows={count(tickets, (x) => x.priority)} /></Card>
            <Card title="By person"><BarList rows={count(tickets, (x) => a.nameOf(x.assigneeId))} /></Card>
          </div>
        )}
      </>}

      {t === "billing" && <>
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Invoiced" value={pkrShort(invoiced)} icon={FileText} color="indigo" hint={`${invMonth.length} invoice${invMonth.length === 1 ? "" : "s"}`} />
          <Stat label="Received" value={pkrShort(received)} icon={Wallet} tone="good" hint={`${pays.length} payment${pays.length === 1 ? "" : "s"}`} />
          <Stat label="Still to receive (all)" value={pkrShort(outstanding)} icon={AlertTriangle} tone={outstanding ? "warn" : "good"} />
          <Stat label="Quotations" value={String(quotes.length)} icon={FileText} color="sky" hint={`${quotes.filter((q) => q.status === "converted").length} became invoices`} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Sales by service">{invMonth.length ? <BarList format={pkr} rows={count(invMonth.flatMap((d) => d.items), (i) => i.name, (i) => i.qty * i.rate).slice(0, 8)} /> : <Empty>No invoices</Empty>}</Card>
          <Card title="Invoiced by person">{invMonth.length ? <BarList format={pkr} rows={count(invMonth, (d) => a.nameOf(d.ownerId), (d) => totalsOf(d).total)} /> : <Empty>No invoices</Empty>}</Card>
          <Card title="Received by person">{pays.length ? <BarList format={pkr} rows={count(pays, (p) => a.nameOf(p.owner), (p) => p.amount)} /> : <Empty>No payments</Empty>}</Card>
        </div>
      </>}

      {t === "payroll" && <>
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Employees" value={String(prow.length)} icon={CalendarCheck} color="sky" hint={run ? `${prow.filter((x) => run.emp[x.employeeId]?.approved).length} approved` : "Not generated"} />
          <Stat label="Gross" value={pkrShort(prow.reduce((s, x) => s + x.gross, 0))} icon={Wallet} color="indigo" />
          <Stat label="Deductions" value={pkrShort(prow.reduce((s, x) => s + x.totalDeductions, 0))} icon={Receipt} color="rose" />
          <Stat label="Net" value={pkrShort(prow.reduce((s, x) => s + x.net, 0))} icon={BadgeCheck} tone="good" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Net salary by department"><BarList format={pkr} rows={count(prow, (x) => x.department, (x) => x.net)} /></Card>
          <Card title="Deductions by type"><BarList format={pkr} rows={count(prow.flatMap((x) => x.deductions), (l) => (l.code === "RET" ? "Retention" : l.code === "MISC" ? "Miscellaneous" : l.code === "ADV" ? "Advances / Loans" : "Fines"), (l) => l.amount)} /></Card>
        </div>
      </>}

      {t === "expenses" && <>
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Approved spend" value={pkrShort(expTotal)} icon={Receipt} color="amber" hint={limit ? `${Math.round((expTotal / limit) * 100)}% of ${pkrShort(limit)} budget` : undefined} />
          <Stat label="Waiting approval" value={String(exp.filter((x) => x.stage !== "approved").length)} icon={AlertTriangle} tone="warn" />
          <Stat label="Unpaid claims" value={String(expApproved.filter((x) => x.kind === "claim" && !x.paid).length)} icon={Wallet} color="rose" />
          <Stat label="Entries" value={String(exp.length)} icon={FileText} color="sky" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="By category">{expApproved.length ? <BarList format={pkr} rows={count(expApproved, (x) => x.category, (x) => x.amount)} /> : <Empty>No approved expenses</Empty>}</Card>
          <Card title="By person">{expApproved.length ? <BarList format={pkr} rows={count(expApproved, (x) => a.nameOf(x.submittedById), (x) => x.amount)} /> : <Empty>No approved expenses</Empty>}</Card>
        </div>
      </>}
    </>
  );
}
