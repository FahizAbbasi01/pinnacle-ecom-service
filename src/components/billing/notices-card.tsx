"use client";

import Link from "next/link";
import { AlertCircle, Megaphone, Pin } from "lucide-react";
import { useBilling } from "../billing-store";
import { useActor } from "../crm/common";
import { Card } from "../ui";
import { fmtDt } from "@/lib/dates";

/** Latest notices for every dashboard. */
export function NoticesCard({ className = "" }: { className?: string }) {
  const b = useBilling();
  const { nameOf } = useActor();
  if (!b || !b.notices.length) return null;
  const list = [...b.notices].sort((x, y) => Number(y.pinned) - Number(x.pinned) || y.at.localeCompare(x.at)).slice(0, 3);
  return (
    <Card title="Notice board" action={{ label: "All notices", href: "/notices" }} className={className} bodyClass="p-0">
      <ul className="divide-y divide-navy-50">
        {list.map((n) => (
          <li key={n.id}>
            <Link href="/notices" className="flex items-start gap-3 px-4 py-3 hover:bg-navy-50/50 sm:px-5">
              <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${n.important ? "bg-orange-100 text-orange-700" : "bg-navy-50 text-navy-700"}`}>{n.important ? <AlertCircle size={15} /> : <Megaphone size={15} />}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-[13px] font-semibold text-navy-900">{n.pinned && <Pin size={11} className="text-brand-600" />}<span className="truncate">{n.title}</span></div>
                <div className="line-clamp-2 text-xs text-slate-500">{n.body}</div>
                <div className="text-[11px] text-slate-400">{nameOf(n.byId)} · {fmtDt(n.at)}</div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
