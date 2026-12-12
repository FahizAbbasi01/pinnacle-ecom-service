"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useHR } from "@/components/hr-store";
import { EmployeeForm, emptyDraft } from "@/components/hr/employee-form";
import { Loading } from "@/components/forms";
import { Card } from "@/components/ui";

export default function NewEmployeePage() {
  const { role, now, can, ensureAccount } = useRole();
  const hr = useHR();
  const router = useRouter();
  if (!hr || !now) return <Loading />;

  if (!can("hrm/employees", 2)) {
    return (
      <Card><div className="flex flex-col items-center py-12 text-center text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />Only Admin and Super Admin can add employees.</div></Card>
    );
  }

  return (
    <>
      <Link href="/hrm/employees" className="mb-3 flex w-fit items-center gap-1 text-xs text-slate-500 hover:text-navy-800"><ArrowLeft size={13} /> All employees</Link>
      <h1 className="mb-5 text-xl font-semibold text-navy-900">Add employee</h1>
      <EmployeeForm
        initial={emptyDraft(hr.today)}
        role={role}
        now={now}
        today={hr.today}
        onCancel={() => router.push("/hrm/employees")}
        onSave={(d) => {
          const { id: _ignored, ...rest } = d;
          const id = hr.addEmployee({ ...rest, documents: rest.documents.map((doc, i) => ({ ...doc, id: `doc-${Date.now()}-${i}` })) });
          ensureAccount(id);
          router.push(`/hrm/employees/${id}`);
        }}
      />
    </>
  );
}
