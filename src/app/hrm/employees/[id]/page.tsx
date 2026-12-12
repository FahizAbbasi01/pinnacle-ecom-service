"use client";

import { use } from "react";
import { Lock } from "lucide-react";
import { useRole } from "@/components/role-context";
import { EmployeeDetail } from "@/components/hr/employee-detail";
import { Card } from "@/components/ui";
import { useActor } from "@/components/crm/common";

export default function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { me } = useRole();
  const { inScope } = useActor();
  if (!inScope("hrm/employees", [id])) {
    return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to this employee&apos;s profile.</div></Card>;
  }
  return <EmployeeDetail id={id} self={id === me} />;
}
