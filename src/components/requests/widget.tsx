"use client";

import Link from "next/link";
import { ArrowRight, Send } from "lucide-react";
import { useRequests } from "../requests-store";
import { useActor } from "../crm/common";
import { useRole } from "../role-context";
import { Card } from "../ui";
import { RequestStatusBadge } from "./common";
import { isActive } from "@/lib/request-types";
import { fmtDt } from "@/lib/dates";

/**
 * Dashboard card. Super Admin: every open request in the office with its latest message.
 * Everyone else: requests waiting for them, then their own requests in progress.
 */
export function RequestsCard() {
  const rq = useRequests();
  const { now } = useRole();
  const { me, nameOf, inScope, scope } = useActor();
  if (!rq || !now) return null;
  const all = scope("requests") === "all";
  const visible = rq.requests.filter((r) => inScope("requests", r.people) && isActive(r.status));
  const waiting = visible.filter((r) => r.holderId === me);
  const list = (all ? visible : [...waiting, ...visible.filter((r) => r.createdById === me && r.holderId !== me)])
    .sort((a, b) => Number(b.holderId === me) - Number(a.holderId === me) || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5);
  const today = now.toISOString().slice(0, 10);
  if (!all && list.length === 0) return null;
  return (
    <Card className="mb-5" title={all ? `Requests & Approvals · ${visible.length} open` : `Requests · ${waiting.length} waiting for you`}
      action={{ label: "Open all", href: "/requests" }} bodyClass="p-0">
      {list.length === 0 ? <div className="p-4 text-[13px] text-slate-500">No open requests.</div> : (
        <ul className="divide-y divide-navy-50">
          {list.map((r) => {
            const last = [...r.messages].reverse().find((m) => m.text);
            return (
              <li key={r.id}>
                <Link href={`/requests/${r.id}`} className={`flex items-start gap-3 px-4 py-3 hover:bg-navy-50/50 sm:px-5 ${r.holderId === me ? "bg-amber-50/40" : ""}`}>
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-indigo-100 text-indigo-700"><Send size={14} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold text-navy-900">{r.subject}</span>
                      <RequestStatusBadge s={r.status} />
                      <span className="text-[11px] text-slate-400">{r.category}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
                      {nameOf(r.createdById)} <ArrowRight size={11} /> <b className="font-semibold text-navy-800">{r.holderId === me ? "You" : nameOf(r.holderId)}</b> · {fmtDt(r.updatedAt, today)}
                    </div>
                    {last && <div className="truncate text-xs text-slate-400">{nameOf(last.byId)}: {last.text}</div>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
