"use client";

import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import type { Ticket } from "@/lib/crm-types";
import { SLA, type Priority } from "@/lib/policy";
import { countdown } from "@/lib/format";
import { parseDt } from "@/lib/dates";
import { Badge } from "../ui";
import type { CRM } from "./common";

export const PRIORITY_COLOR: Record<Priority, "red" | "amber" | "blue" | "gray"> = { very_high: "red", high: "amber", medium: "blue", low: "gray" };
export const PRIORITIES: Priority[] = ["very_high", "high", "medium", "low"];

export function slaText(p: Priority, crm: CRM) {
  const r = crm.sla[p];
  return r.hours ? `${r.hours} hour${r.hours === 1 ? "" : "s"}` : `${r.workingDays} working day${r.workingDays === 1 ? "" : "s"}`;
}

/** Remaining time with a bar that empties as the deadline approaches. */
export function SlaTimer({ t, crm, compact = false }: { t: Ticket; crm: CRM; compact?: boolean }) {
  const done = t.status === "resolved" || t.status === "closed";
  const due = crm.ticketDue(t);
  if (done) {
    const onTime = t.resolvedAt ? parseDt(t.resolvedAt) <= due : true;
    return (
      <span className={`flex items-center gap-1 text-xs font-semibold ${onTime ? "text-emerald-600" : "text-amber-600"}`}>
        <CheckCircle2 size={12} /> {onTime ? "Fixed on time" : "Fixed late"}
      </span>
    );
  }
  const cd = countdown(due, crm.now);
  const total = due.getTime() - parseDt(t.createdAt).getTime();
  const left = Math.max(0, due.getTime() - crm.now.getTime());
  const pct = total > 0 ? (left / total) * 100 : 0;
  const tone = cd.overdue ? "bg-rose-500" : pct < 25 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className={compact ? "w-28 text-right" : "w-full"}>
      <div className={`tabular flex items-center gap-1 text-xs font-semibold ${compact ? "justify-end" : ""} ${cd.overdue ? "text-rose-600" : pct < 25 ? "text-amber-600" : "text-navy-700"}`}>
        {cd.overdue ? <AlertTriangle size={12} /> : <Clock size={12} />} {cd.text}
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-navy-50">
        <div className={`h-1.5 rounded-full ${tone}`} style={{ width: `${cd.overdue ? 100 : Math.max(4, pct)}%` }} />
      </div>
    </div>
  );
}

export function PriorityBadge({ p }: { p: Priority }) {
  return <Badge color={PRIORITY_COLOR[p]}>{SLA[p].label}</Badge>;
}
