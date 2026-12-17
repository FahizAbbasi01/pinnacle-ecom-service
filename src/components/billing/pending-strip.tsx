"use client";

import Link from "next/link";
import { ArrowRight, BadgeCheck, FileSignature, FileText, FolderKanban, PackageCheck, Receipt } from "lucide-react";
import { useBilling } from "../billing-store";
import { usePayroll } from "../payroll-store";
import { useOps } from "../ops-store";
import { useRole } from "../role-context";
import { useBillingActor } from "./common";
import { monthLabel } from "@/lib/payroll-types";

/** Approvals from Billing, Payroll and Operations that are waiting for this person. */
export function PendingStrip() {
  const b = useBilling();
  const p = usePayroll();
  const ops = useOps();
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
    if (ops) {
      const closures = ops.projects.filter((pr) => pr.status === "pending_closure").length;
      if (closures) items.push({ href: "/hrm/projects", text: `${closures} project closure${closures > 1 ? "s" : ""} to approve`, icon: FolderKanban });
      const stock = ops.inventory.filter((it) => it.status === "pending_sa").length;
      if (stock) items.push({ href: "/hrm/inventory", text: `${stock} inventory stock entr${stock > 1 ? "ies" : "y"} to approve`, icon: PackageCheck });
    }
  }
  if (ops) {
    const exp = ops.expenses.filter((e) => {
      if (e.stage === "approved" || e.stage === "rejected") return false;
      if (e.submittedById === r.me && !isSA) return false;
      if (isSA) return true;
      return r.role === "admin" && r.canApprove && e.stage === "pending_admin";
    }).length;
    if (exp) items.push({ href: "/hrm/expenses", text: `${exp} expense${exp > 1 ? "s" : ""} waiting for your approval`, icon: Receipt });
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
