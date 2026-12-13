"use client";

import { useQueryAction } from "@/components/quick-actions";
import { useState } from "react";
import { useRole } from "@/components/role-context";
import { useHR } from "@/components/hr-store";
import { useActor } from "@/components/crm/common";
import { Loading, Tabs } from "@/components/forms";
import { PageHeader } from "@/components/ui";
import { CorrectionRequests, DailySheet, Holidays, LeaveRequests, MonthlySummary } from "@/components/hr/attendance-admin";
import { CheckInBar, MyAttendance } from "@/components/hr/attendance-self";
import { OFFICE_POLICY, shiftText } from "@/lib/policy";
import { canActOn } from "@/lib/approvals";

type Tab = "mine" | "daily" | "monthly" | "leaves" | "corrections" | "holidays";

export default function AttendancePage() {
  const r = useRole();
  const { scope, can } = useActor();
  const hr = useHR();
  const own = scope("hrm/attendance") === "own";
  const [tab, setTab] = useState<Tab>(own ? "mine" : "daily");
  useQueryAction("tab", (v) => setTab(v as Tab));
  if (!hr) return <Loading />;

  const who = { id: r.me, panel: r.role, canApprove: r.canApprove };
  const waiting = (list: { stage: Parameters<typeof canActOn>[0]; employeeId: string }[]) =>
    list.filter((x) => canActOn(x.stage, who, { id: x.employeeId, supervisorId: hr.employee(x.employeeId)?.supervisorId })).length;
  const pendingLeaves = waiting(hr.leaves);
  const pendingCorr = waiting(hr.corrections);
  const hasTeam = hr.employees.some((e) => e.supervisorId === r.me);

  // Only their own attendance and nobody to approve → simple self-service page.
  if (own && !hasTeam && !pendingLeaves && !pendingCorr) {
    return (
      <>
        <PageHeader title="My Attendance" subtitle={`Shift ${shiftText()}`} />
        <MyAttendance hr={hr} employeeId={r.me} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Attendance" subtitle={`Shift ${shiftText()} · ${OFFICE_POLICY.graceMinutes}-minute grace time`} />
      {tab !== "mine" && <CheckInBar hr={hr} employeeId={r.me} now={r.now ?? new Date()} />}
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "mine", label: "My attendance" },
          ...(!own ? [{ id: "daily" as Tab, label: "Daily sheet" }, { id: "monthly" as Tab, label: "Monthly summary" }] : []),
          { id: "leaves", label: "Leave requests", count: pendingLeaves },
          { id: "corrections", label: "Corrections", count: pendingCorr },
          { id: "holidays", label: "Holidays" },
        ]}
      />
      {tab === "mine" && <MyAttendance hr={hr} employeeId={r.me} />}
      {tab === "daily" && !own && <DailySheet hr={hr} />}
      {tab === "monthly" && !own && <MonthlySummary hr={hr} />}
      {tab === "leaves" && <LeaveRequests hr={hr} />}
      {tab === "corrections" && <CorrectionRequests hr={hr} />}
      {tab === "holidays" && <Holidays hr={hr} editable={can("hrm/attendance", 3) && r.role !== "employee"} />}
    </>
  );
}
