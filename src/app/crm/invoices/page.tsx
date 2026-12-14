"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FileText, Lock, Plus, Receipt, Wallet, AlertTriangle, CheckCheck } from "lucide-react";
import { useBilling } from "@/components/billing-store";
import { useBillingActor, DocStatus } from "@/components/billing/common";
import { Pills, SearchInput, PersonSelect } from "@/components/crm/common";
import { useQueryAction } from "@/components/quick-actions";
import { Button, Loading, Select } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { useRole } from "@/components/role-context";
import { instalmentState, totalsOf, type BillDoc } from "@/lib/billing-types";
import { fmtDate, ymd } from "@/lib/dates";
import { pkr, pkrShort } from "@/lib/format";

type View = "invoices" | "quotations" | "approvals";

export default function InvoicesPage() {
  const b = useBilling();
  const { now } = useRole();
  const a = useBillingActor();
  const [view, setView] = useState<View | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [who, setWho] = useState("");
  useQueryAction("view", (v) => setView(v as View));

  const visible = useMemo(() => (b ? b.docs.filter(a.seesDoc) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [b, a.me]);
  if (!b || !now) return <Loading />;
  if (!a.can("crm/invoices")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to Invoices & Quotations.</div></Card>;

  const today = ymd(now);
  const month = today.slice(0, 7);
  const invoices = visible.filter((d) => d.kind === "invoice");
  const quotes = visible.filter((d) => d.kind === "quotation");
  const toApprove = b.docs.filter((d) => (d.cancelReq && a.canDecide(d.cancelReq)) || (d.instalmentReq && a.canDecide(d.instalmentReq)));
  const v: View = view ?? (toApprove.length ? "approvals" : "invoices");
  const live = invoices.filter((d) => d.status !== "cancelled");
  const monthInv = live.filter((d) => d.date.startsWith(month)).reduce((s, d) => s + totalsOf(d).total, 0);
  const received = live.flatMap((d) => d.payments).filter((p) => p.date.startsWith(month)).reduce((s, p) => s + p.amount, 0);
  const outstanding = live.reduce((s, d) => s + totalsOf(d).balance, 0);
  const overdue = live.filter((d) => instalmentState(d, today).some((p) => p.status === "overdue")).length;

  const src = v === "invoices" ? invoices : v === "quotations" ? quotes : toApprove;
  const s = q.trim().toLowerCase();
  const rows = src
    .filter((d) => (!status || d.status === status) && (!who || d.ownerId === who) &&
      (!s || [d.number, d.customer.name, d.customer.phone, d.customer.business ?? "", ...d.items.map((i) => i.name)].some((x) => x.toLowerCase().includes(s))))
    .sort((x, y) => y.date.localeCompare(x.date) || y.number.localeCompare(x.number));
  const statusOpts = v === "quotations"
    ? [["draft", "Draft"], ["sent", "Sent"], ["accepted", "Accepted"], ["declined", "Declined"], ["converted", "Invoiced"]]
    : [["unpaid", "Unpaid"], ["partial", "Partly paid"], ["paid", "Paid"], ["cancelled", "Cancelled"]];
  const people = Array.from(new Set(visible.map((d) => d.ownerId))).map((id) => ({ id, name: a.nameOf(id) }));

  return (
    <>
      <PageHeader
        title="Invoices & Quotations"
        subtitle="Send a quotation first. When the client agrees, turn it into an invoice."
        right={a.canMake && <div className="flex gap-2">
          <Link href="/crm/invoices/new?kind=quotation"><Button variant="secondary"><Plus size={15} /> Quotation</Button></Link>
          <Link href="/crm/invoices/new?kind=invoice"><Button><Plus size={15} /> Invoice</Button></Link>
        </div>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Invoiced this month" color="indigo" value={pkrShort(monthInv)} icon={FileText} hint={`${live.filter((d) => d.date.startsWith(month)).length} invoices`} />
        <Stat label="Received this month" value={pkrShort(received)} icon={Wallet} tone="good" />
        <Stat label="Still to receive" color="orange" value={pkrShort(outstanding)} icon={Receipt} hint={<Link href="/crm/recoveries" className="text-brand-600">Pending recoveries →</Link>} />
        <Stat label="Overdue invoices" value={String(overdue)} icon={AlertTriangle} tone={overdue ? "bad" : "good"} hint={overdue ? "Instalment date passed" : "None"} />
      </div>

      <div className="mb-3">
        <Pills<View> value={v} onChange={(x) => { setView(x); setStatus(""); }} items={[
          { id: "invoices", label: "Invoices", count: invoices.length },
          { id: "quotations", label: "Quotations", count: quotes.length },
          ...(toApprove.length || v === "approvals" ? [{ id: "approvals" as View, label: "Waiting for my approval", count: toApprove.length }] : []),
        ]} />
      </div>

      <Card bodyClass="p-0">
        {v !== "approvals" && (
          <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
            <SearchInput value={q} onChange={setQ} placeholder="Search number, client, phone, service" />
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="!w-auto flex-1 sm:!w-44 sm:flex-none"
              options={[{ value: "", label: "Any status" }, ...statusOpts.map(([value, label]) => ({ value, label }))]} />
            {people.length > 1 && <PersonSelect value={who} onChange={setWho} people={people} allLabel="Anyone" className="!w-auto flex-1 sm:!w-44 sm:flex-none" />}
          </div>
        )}
        {rows.length === 0 ? <Empty>{v === "approvals" ? <><CheckCheck className="mx-auto mb-1" size={18} />Nothing waiting for you</> : "Nothing here yet"}</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((d) => <Row key={d.id} d={d} today={today} nameOf={a.nameOf} />)}
          </ul>
        )}
      </Card>
    </>
  );
}

function Row({ d, today, nameOf }: { d: BillDoc; today: string; nameOf: (id: string) => string }) {
  const t = totalsOf(d);
  const next = d.kind === "invoice" && d.status !== "cancelled" ? instalmentState(d, today).find((p) => p.status !== "paid") : undefined;
  const pending = d.cancelReq && !["approved", "rejected"].includes(d.cancelReq.stage) ? "Cancellation requested"
    : d.instalmentReq && !["approved", "rejected"].includes(d.instalmentReq.stage) ? "Instalments requested" : "";
  return (
    <li>
      <Link href={`/crm/invoices/${d.id}`} className="flex items-start gap-3 px-4 py-3 hover:bg-navy-50/50 sm:px-5">
        <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${d.kind === "invoice" ? "bg-indigo-100 text-indigo-700" : "bg-sky-100 text-sky-700"}`}><FileText size={16} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="tabular text-xs font-bold text-navy-700">{d.number}</span>
            <DocStatus d={d} />
            {pending && <Badge color="amber">{pending}</Badge>}
            {next?.status === "overdue" && <Badge color="red">Overdue</Badge>}
          </div>
          <div className="mt-0.5 truncate text-[13px] font-semibold text-navy-900">{d.customer.name}{d.customer.business ? ` · ${d.customer.business}` : ""}</div>
          <div className="truncate text-xs text-slate-500">{d.items.map((i) => i.name).join(", ")} · {fmtDate(d.date)} · {nameOf(d.ownerId)}</div>
          {next && next.status !== "paid" && <div className="text-xs text-slate-500">Next: {pkr(next.left)} due {fmtDate(next.dueDate)}</div>}
        </div>
        <div className="shrink-0 text-right">
          <div className="tabular text-sm font-bold text-navy-900">{pkr(t.total)}</div>
          {d.kind === "invoice" && d.status !== "cancelled" && t.balance > 0 && t.paid > 0 && <div className="tabular text-xs text-slate-500">{pkr(t.balance)} left</div>}
        </div>
      </Link>
    </li>
  );
}
