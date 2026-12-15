"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, FileSignature, FileText } from "lucide-react";
import { useBilling } from "../billing-store";
import { usePayroll } from "../payroll-store";
import { useRole } from "../role-context";
import { useBillingActor } from "./common";
import { monthLabel } from "@/lib/payroll-types";

/** Approvals from Billing and Payroll that are waiting for this person. */
export function PendingStrip() {
  const b = useBilling();
  const p = usePayroll();
  const r = useRole();
  const a = useBillingActor();
  if (!b || !p) return null;
  const items: { href: string; text: string; icon: typeof FileText }[] = [];
  const isSA = r.role === "superadmin";
  if (isSA) {
    for (const run of p.runs) {
      const waiting = p.rowsFor(run.month).filter((x) => !run.emp[x.employeeId]?.approved).length;
      if (waiting) items.push({ href: `/hrm/payroll?m=${run.month}`, text: `${monthLabel(run.month)} salaries: ${waiting} waiting for your approval`, icon: BadgeCheck });
    }
    const letters = p.letters.filter((l) => l.status === "pending_sa").length;
    if (letters) items.push({ href: "/hrm/letters", text: `${letters} HR letter${letters > 1 ? "s" : ""} to approve`, icon: FileSignature });
  }
  const inv = b.docs.filter((d) => (d.cancelReq && a.canDecide(d.cancelReq)) || (d.instalmentReq && a.canDecide(d.instalmentReq))).length;
  if (inv) items.push({ href: "/crm/invoices?view=approvals", text: `${inv} invoice request${inv > 1 ? "s" : ""} (cancel / instalments) to approve`, icon: FileText });
  if (!items.length) return null;
  return (
    <div className="mb-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((it) => (
        <Link key={it.href} href={it.href} className="flex items-center gap-3 rounded-2xl bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-100">
          <it.icon size={16} className="shrink-0" /><span className="min-w-0 flex-1">{it.text}</span><ArrowRight size={14} />
        </Link>
      ))}
    </div>
  );
}
