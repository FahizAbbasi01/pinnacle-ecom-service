"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useHR } from "./hr-store";
import type { AttendanceRecord, ApprovalRequest, Ticket, FinanceSummary } from "@/lib/types";
import { SLA, slaDue, type Priority, type SlaRule } from "@/lib/policy";
import Link from "next/link";
import { useCRM } from "./crm-store";
import { countdown, pkr, pkrShort, time } from "@/lib/format";
import { employeeName } from "@/lib/data";

function useNameOf() {
  const hr = useHR();
  return (id: string) => hr?.nameOf(id) ?? employeeName(id);
}
import { Badge, Empty } from "./ui";

/* ---------------- Attendance ---------------- */

const ATT = [
  { key: "present", label: "Present", color: "bg-emerald-500", dot: "bg-emerald-500" },
  { key: "late", label: "Late", color: "bg-amber-400", dot: "bg-amber-400" },
  { key: "leave", label: "On leave", color: "bg-sky-400", dot: "bg-sky-400" },
  { key: "absent", label: "Absent", color: "bg-rose-500", dot: "bg-rose-500" },
] as const;

export function AttendanceSnapshot({ records }: { records: AttendanceRecord[] }) {
  const total = records.length;
  const counts = Object.fromEntries(ATT.map((a) => [a.key, records.filter((r) => r.status === a.key).length]));
  const inOffice = counts.present + counts.late;
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="tabular text-3xl font-semibold text-navy-900">{inOffice}</span>
        <span className="text-sm text-slate-500">of {total} in office</span>
      </div>
      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
        {ATT.map((a) => (
          <div key={a.key} className={a.color} style={{ width: `${(counts[a.key] / total) * 100}%` }} title={`${a.label}: ${counts[a.key]}`} />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2">
        {ATT.map((a) => (
          <div key={a.key} className="flex items-center gap-2 whitespace-nowrap text-[13px]">
            <span className={`h-2 w-2 rounded-full ${a.dot}`} />
            <span className="text-slate-600">{a.label}</span>
            <span className="tabular ml-auto font-medium text-navy-900">{counts[a.key]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NotInOfficeList({ records }: { records: AttendanceRecord[] }) {
  const rows = records.filter((r) => r.status !== "present");
  const order = { late: 0, absent: 1, leave: 2, present: 3 };
  rows.sort((a, b) => order[a.status] - order[b.status]);
  return (
    <ul className="divide-y divide-navy-50">
      {rows.map((r) => (
        <li key={r.employeeId} className="flex items-center justify-between py-2 text-[13px]">
          <span className="text-slate-700">{employeeName(r.employeeId)}</span>
          {r.status === "late" && <Badge color="amber">Late · {time(r.checkIn!)}</Badge>}
          {r.status === "absent" && <Badge color="red">Absent</Badge>}
          {r.status === "leave" && <Badge color="blue">On leave</Badge>}
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Tickets with SLA ---------------- */

const PRIORITY_COLOR = { very_high: "red", high: "amber", medium: "blue", low: "gray" } as const;

export function withSla(tickets: Ticket[], now: Date, rules?: Record<Priority, SlaRule>) {
  return tickets
    .map((t) => {
      const due = slaDue(t.createdAt, t.priority, rules);
      return { ...t, due, cd: countdown(due, now) };
    })
    .sort((a, b) => a.due.getTime() - b.due.getTime());
}

export function TicketList({ tickets, now, showAssignee = true, limit }: {
  tickets: Ticket[]; now: Date; showAssignee?: boolean; limit?: number;
}) {
  const crm = useCRM();
  const nameOf = useNameOf();
  const rows = withSla(tickets, now, crm?.sla).slice(0, limit);
  if (!rows.length) return <Empty>No open tickets</Empty>;
  return (
    <ul className="divide-y divide-navy-50">
      {rows.map((t) => (
        <li key={t.id}>
          <Link href={`/crm/complaints/${t.id}`} className="flex items-start gap-3 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-slate-400">{t.id}</span>
              <Badge color={PRIORITY_COLOR[t.priority]}>{SLA[t.priority].label}</Badge>
              <Badge>{t.type}</Badge>
            </div>
            <div className="mt-1 truncate text-[13px] font-medium text-navy-800">{t.subject}</div>
            <div className="text-xs text-slate-500">
              {t.customerName}
              {showAssignee && <> · {nameOf(t.assigneeId)}</>}
            </div>
          </div>
          <div className={`tabular shrink-0 text-right text-xs font-medium ${t.cd.overdue ? "text-rose-600" : "text-slate-600"}`}>
            {t.cd.overdue && <AlertTriangle size={12} className="mb-0.5 mr-1 inline" />}
            {t.cd.text}
          </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Approvals ---------------- */

export function ApprovalList({ items, actionLabel, onDecide, allowForward = false }: {
  items: ApprovalRequest[];
  actionLabel: string;
  /** Return true if the decision was saved; sample-only items are just hidden for this visit. */
  onDecide?: (id: string, d: "approve" | "reject" | "forward") => boolean;
  allowForward?: boolean;
}) {
  const nameOf = useNameOf();
  const [hidden, setHidden] = useState<string[]>([]);
  const visible = items.filter((a) => !hidden.includes(a.id));
  const act = (id: string, d: "approve" | "reject" | "forward") => {
    const saved = onDecide?.(id, d);
    if (!saved) setHidden((h) => [...h, id]);
  };
  if (!visible.length) return <Empty>Nothing waiting for you</Empty>;
  return (
    <ul className="divide-y divide-navy-50">
      {visible.map((a) => (
        <li key={a.id} className="flex items-center gap-3 py-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Badge color="brand">{a.kind}</Badge>
              {a.amount && <span className="tabular text-xs font-medium text-slate-700">{pkr(a.amount)}</span>}
            </div>
            <div className="mt-1 truncate text-[13px] text-navy-800">{a.detail}</div>
            <div className="text-xs text-slate-500">{nameOf(a.requesterId)}</div>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button onClick={() => act(a.id, "reject")} className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-navy-50/50">
              Reject
            </button>
            {allowForward && (
              <button onClick={() => act(a.id, "forward")} className="hidden rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-navy-50/50 sm:block">
                Forward
              </button>
            )}
            <button onClick={() => act(a.id, "approve")} className="rounded-md bg-brand-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-700">
              {actionLabel}
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Revenue trend ---------------- */

export function RevenueTrend({ finance }: { finance: FinanceSummary }) {
  const max = Math.max(...finance.trend.map((t) => t.invoiced));
  return (
    <div>
      <div className="mb-3 flex gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> Invoiced</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-navy-600" /> Received</span>
      </div>
      <div className="flex h-40 items-end gap-3">
        {finance.trend.map((t) => (
          <div key={t.month} className="flex flex-1 flex-col items-center gap-1.5">
            <div className="flex h-32 w-full items-end justify-center gap-1">
              <div className="w-1/3 max-w-5 rounded-t bg-brand-500" style={{ height: `${(t.invoiced / max) * 100}%` }} title={`Invoiced ${pkrShort(t.invoiced)}`} />
              <div className="w-1/3 max-w-5 rounded-t bg-navy-600" style={{ height: `${(t.received / max) * 100}%` }} title={`Received ${pkrShort(t.received)}`} />
            </div>
            <span className="text-[11px] text-slate-500">{t.month}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
