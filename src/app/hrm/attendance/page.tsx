"use client";

import { useQueryAction } from "@/components/quick-actions";
import { useState } from "react";
import { useRole } from "@/components/role-context";
import { useHR } from "@/components/hr-store";
import { Loading, Tabs } from "@/components/forms";
import { PageHeader } from "@/components/ui";
import { CorrectionRequests, DailySheet, Holidays, LeaveRequests, MonthlySummary } from "@/components/hr/attendance-admin";
import { MyAttendance } from "@/components/hr/attendance-self";
import { CURRENT_EMPLOYEE_ID } from "@/lib/data";
import { OFFICE_POLICY } from "@/lib/policy";

type Tab = "daily" | "monthly" | "leaves" | "corrections" | "holidays";

export default function AttendancePage() {
  const { role } = useRole();
  const hr = useHR();
  const [tab, setTab] = useState<Tab>("daily");
  useQueryAction("tab", (v) => setTab(v as Tab));
  if (!hr) return <Loading />;

  if (role === "employee") {
    return (
      <>
        <PageHeader title="My Attendance" subtitle="Shift 9:00 AM – 5:30 PM, Monday to Saturday" />
        <MyAttendance hr={hr} employeeId={CURRENT_EMPLOYEE_ID} />
      </>
    );
  }

  const mine = (stage: string) => (role === "admin" ? stage === "pending_l1" : stage.startsWith("pending"));
  const pendingLeaves = hr.leaves.filter((l) => mine(l.stage)).length;
  const pendingCorr = hr.corrections.filter((c) => mine(c.stage)).length;

  return (
    <>
      <PageHeader
        title="Attendance"
        subtitle={`Shift 9:00 AM – 5:30 PM, Mon–Sat · ${OFFICE_POLICY.graceMinutes}-minute grace time`}
      />
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "daily", label: "Daily sheet" },
          { id: "monthly", label: "Monthly summary" },
          { id: "leaves", label: "Leave requests", count: pendingLeaves },
          { id: "corrections", label: "Corrections", count: pendingCorr },
          { id: "holidays", label: "Holidays" },
        ]}
      />
      {tab === "daily" && <DailySheet hr={hr} />}
      {tab === "monthly" && <MonthlySummary hr={hr} />}
      {tab === "leaves" && <LeaveRequests hr={hr} />}
      {tab === "corrections" && <CorrectionRequests hr={hr} />}
      {tab === "holidays" && <Holidays hr={hr} editable={role === "superadmin"} />}
    </>
  );
}
