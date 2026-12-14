"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, CalendarClock, HandCoins, Lock, Users, Wallet } from "lucide-react";
import { useBilling } from "@/components/billing-store";
import { useBillingActor } from "@/components/billing/common";
import { Pills, PersonSelect, SearchInput, downloadCsv } from "@/components/crm/common";
import { Button, Loading } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { useRole } from "@/components/role-context";
import { instalmentState, totalsOf } from "@/lib/billing-types";
import { addDays, fmtDate, ymd } from "@/lib/dates";
import { pkr, pkrShort } from "@/lib/format";

type View = "all" | "overdue" | "week";

export default function RecoveriesPage() {
  const b = useBilling();
  const { now } = useRole();
  const a = useBillingActor();
  const [view, setView] = useState<View>("all");
  const [who, setWho] = useState("");
  const [q, setQ] = useState("");
  if (!b || !now) return <Loading />;
  if (!a.can("crm/recoveries")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to Pending Recoveries.</div></Card>;

  const today = ymd(now);
  const week = addDays(today, 7);
  const rows = b.docs
    .filter((d) => d.kind === "invoice" && d.status !== "cancelled" && a.inScope("crm/recoveries", [d.ownerId]))
    .map((d) => {
      const t = totalsOf(d);
      const plan = instalmentState(d, today);
      const next = plan.find((p) => p.status !== "paid");
      const overdueAmt = plan.filter((p) => p.status === "overdue").reduce((s, p) => s + p.left, 0)
        + plan.filter((p) => p.status === "partial" && p.dueDate < today).reduce((s, p) => s + p.left, 0);
      const days = next && next.dueDate < today ? Math.round((Date.parse(today) - Date.parse(next.dueDate)) / 86400000) : 0;
      return { d, t, next, overdueAmt, days };
    })
    .filter((x) => x.t.balance > 0);
  const total = rows.reduce((s, x) => s + x.t.balance, 0);
  const overdue = rows.filter((x) => x.overdueAmt > 0);
  const dueWeek = rows.filter((x) => x.next && x.next.dueDate >= today && x.next.dueDate <= week);
  const month = today.slice(0, 7);
  const received = b.docs.filter((d) => a.inScope("crm/recoveries", [d.ownerId])).flatMap((d) => d.payments).filter((p) => p.date.startsWith(month)).reduce((s, p) => s + p.amount, 0);
  const s = q.trim().toLowerCase();
  const list = (view === "overdue" ? overdue : view === "week" ? dueWeek : rows)
    .filter((x) => (!who || x.d.ownerId === who) && (!s || [x.d.number, x.d.customer.name, x.d.customer.phone].some((v) => v.toLowerCase().includes(s))))
    .sort((x, y) => y.days - x.days || (x.next?.dueDate ?? "").localeCompare(y.next?.dueDate ?? ""));
  const byPerson = Object.values(rows.reduce<Record<string, { id: string; total: number; overdue: number; count: number }>>((m, x) => {
    const k = x.d.ownerId;
    m[k] = m[k] ?? { id: k, total: 0, overdue: 0, count: 0 };
    m[k].total += x.t.balance; m[k].overdue += x.overdueAmt; m[k].count++;
    return m;
  }, {})).sort((x, y) => y.total - x.total);
  const people = byPerson.map((p) => ({ id: p.id, name: a.nameOf(p.id) }));

  return (
    <>
      <PageHeader title="Pending Recoveries" subtitle="Money still to be received on invoices. Each invoice is the responsibility of the person who made it."
        right={list.length > 0 && <Button variant="secondary" onClick={() => downloadCsv(`recoveries-${today}.csv`,
          ["Invoice", "Client", "Phone", "Responsible", "Total", "Paid", "Balance", "Next due", "Next amount", "Days late"],
          list.map((x) => [x.d.number, x.d.customer.name, x.d.customer.phone, a.nameOf(x.d.ownerId), x.t.total, x.t.paid, x.t.balance, x.next?.dueDate ?? "", x.next?.left ?? "", x.days]),
        )}>Export</Button>} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Still to receive" color="orange" value={pkrShort(total)} icon={HandCoins} hint={`${rows.length} invoices`} />
        <Stat label="Overdue" value={pkrShort(overdue.reduce((s2, x) => s2 + x.overdueAmt, 0))} icon={AlertTriangle} tone={overdue.length ? "bad" : "good"} hint={`${overdue.length} invoices`} />
        <Stat label="Due in next 7 days" color="sky" value={pkrShort(dueWeek.reduce((s2, x) => s2 + (x.next?.left ?? 0), 0))} icon={CalendarClock} hint={`${dueWeek.length} instalments`} />
        <Stat label="Received this month" value={pkrShort(received)} icon={Wallet} tone="good" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <div className="mb-3"><Pills<View> value={view} onChange={setView} items={[
            { id: "all", label: "All pending", count: rows.length },
            { id: "overdue", label: "Overdue", count: overdue.length },
            { id: "week", label: "Due this week", count: dueWeek.length },
          ]} /></div>
          <Card bodyClass="p-0">
            <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
              <SearchInput value={q} onChange={setQ} placeholder="Search invoice, client, phone" />
              {people.length > 1 && <PersonSelect value={who} onChange={setWho} people={people} allLabel="Everyone" className="!w-auto flex-1 sm:!w-48 sm:flex-none" />}
            </div>
            {list.length === 0 ? <Empty>Nothing pending here</Empty> : (
              <ul className="divide-y divide-navy-50">
                {list.map(({ d, t, next, overdueAmt, days }) => (
                  <li key={d.id}>
                    <Link href={`/crm/invoices/${d.id}`} className={`flex items-start gap-3 px-4 py-3 hover:bg-navy-50/50 sm:px-5 ${overdueAmt ? "bg-rose-50/40" : ""}`}>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="tabular text-xs font-bold text-navy-700">{d.number}</span>
                          {overdueAmt > 0 ? <Badge color="red">{days} day{days === 1 ? "" : "s"} late</Badge> : next && next.dueDate <= week ? <Badge color="amber">Due {fmtDate(next.dueDate, { day: "numeric", month: "short" })}</Badge> : null}
                          {d.instalments.length > 1 && <Badge color="navy">Instalment {next?.no}/{d.instalments.length}</Badge>}
                        </div>
                        <div className="mt-0.5 truncate text-[13px] font-semibold text-navy-900">{d.customer.name}{d.customer.business ? ` · ${d.customer.business}` : ""}</div>
                        <div className="text-xs text-slate-500">{d.customer.phone} · {a.nameOf(d.ownerId)}{next ? ` · next ${pkr(next.left)} due ${fmtDate(next.dueDate)}` : ""}</div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="tabular text-sm font-bold text-navy-900">{pkr(t.balance)}</div>
                        <div className="tabular text-[11px] text-slate-400">of {pkr(t.total)}</div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card title="By person responsible">
          {byPerson.length === 0 ? <p className="text-[13px] text-slate-500">Nothing pending.</p> : (
            <ul className="space-y-2">
              {byPerson.map((p) => (
                <li key={p.id}>
                  <button className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-navy-50" onClick={() => setWho(who === p.id ? "" : p.id)}>
                    <Users size={15} className="text-slate-400" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-navy-900">{a.nameOf(p.id)}</span>
                      <span className="text-xs text-slate-500">{p.count} invoice{p.count > 1 ? "s" : ""}{p.overdue ? <span className="text-rose-600"> · {pkr(p.overdue)} overdue</span> : ""}</span>
                    </span>
                    <span className="tabular text-[13px] font-bold">{pkr(p.total)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
