"use client";

import Link from "next/link";
import { use } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { useBilling } from "@/components/billing-store";
import { ReceiptSheet, useBillingActor } from "@/components/billing/common";
import { Button, Loading } from "@/components/forms";
import { Card, Empty } from "@/components/ui";

export default function ReceiptPage({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = use(params);
  const b = useBilling();
  const a = useBillingActor();
  if (!b) return <Loading />;
  const d = b.get(id);
  const p = d?.payments.find((x) => x.id === pid);
  if (!d || !p || !a.seesDoc(d)) return <Card><Empty>Receipt not found. <Link href="/crm/invoices" className="text-brand-600">Back</Link></Empty></Card>;
  return (
    <>
      <div className="mb-3 flex items-center gap-3 print:hidden">
        <Link href={`/crm/invoices/${d.id}`} className="flex items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> {d.number}</Link>
        <Button size="sm" variant="secondary" className="ml-auto" onClick={() => window.print()} data-keep><Printer size={14} /> Print / PDF</Button>
      </div>
      <ReceiptSheet d={d} p={p} s={b.settings} />
    </>
  );
}
