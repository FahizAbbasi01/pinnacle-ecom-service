"use client";

import { use } from "react";
import { Lock } from "lucide-react";
import { useRole } from "@/components/role-context";
import { EmployeeDetail } from "@/components/hr/employee-detail";
import { Card } from "@/components/ui";
import { CURRENT_EMPLOYEE_ID } from "@/lib/data";

export default function EmployeePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { role } = useRole();
  if (role === "employee" && id !== CURRENT_EMPLOYEE_ID) {
    return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You can only view your own profile.</div></Card>;
  }
  return <EmployeeDetail id={id} self={role === "employee"} />;
}
