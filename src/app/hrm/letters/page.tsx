"use client";

import Link from "next/link";
import { useState } from "react";
import { FileSignature, Plus } from "lucide-react";
import { usePayroll } from "@/components/payroll-store";
import { useRole } from "@/components/role-context";
import { useActor, Pills } from "@/components/crm/common";
import { Button, Loading } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { LETTER_TYPES, type LetterType } from "@/lib/payroll-types";
import { LETTER_COLOR, LetterStatus } from "@/components/hr/letters";
import { fmtDate } from "@/lib/dates";

export default function LettersPage() {
  const p = usePayroll();
  const r = useRole();
  const { me, can, inScope, nameOf } = useActor();
  const [type, setType] = useState<LetterType | "all" | "pending">("all");
  if (!p) return <Loading />;
  const canMake = can("hrm/letters", 2);
  const own = r.perm("hrm/letters").scope === "own";
  const list = p.letters.filter((l) => (inScope("hrm/letters", [l.employeeId]) || l.createdById === me) && (l.status === "issued" || canMake || l.createdById === me));
  const pending = list.filter((l) => l.status === "pending_sa");
  const rows = list.filter((l) => type === "all" || (type === "pending" ? l.status === "pending_sa" : l.type === type)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <PageHeader title={own ? "My HR Letters" : "HR Documents"} subtitle={own ? "Official letters issued to you" : "Offer, warning, fine, promotion and termination letters. Promotion and termination are issued by the Super Admin."}
        right={canMake && <Link href="/hrm/letters/new"><Button><Plus size={15} /> New letter</Button></Link>} />
      {!own && (
        <div className="mb-3"><Pills<LetterType | "all" | "pending"> value={type} onChange={setType} items={[
          { id: "all", label: "All", count: list.length },
          ...(pending.length ? [{ id: "pending" as const, label: "Waiting for approval", count: pending.length }] : []),
          ...LETTER_TYPES.map((t) => ({ id: t, label: t, count: list.filter((l) => l.type === t).length })),
        ]} /></div>
      )}
      <Card bodyClass="p-0">
        {rows.length === 0 ? <Empty><FileSignature className="mx-auto mb-1 text-slate-300" size={18} />No letters</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((l) => (
              <li key={l.id}>
                <Link href={`/hrm/letters/${l.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-navy-50/50 sm:px-5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-100 text-sky-700"><FileSignature size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="tabular text-xs font-bold text-navy-700">{l.number}</span>
                      <Badge color={LETTER_COLOR[l.type]}>{l.type}</Badge>
                      <LetterStatus l={l} />
                    </div>
                    <div className="truncate text-[13px] font-semibold text-navy-900">{nameOf(l.employeeId)} – {l.subject}</div>
                    <div className="text-xs text-slate-500">{fmtDate(l.date)} · by {nameOf(l.createdById)}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
