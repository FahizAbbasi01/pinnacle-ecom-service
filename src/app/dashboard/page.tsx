"use client";

import { useRole } from "@/components/role-context";
import { SuperAdminDashboard } from "@/components/dashboards/super-admin";
import { AdminDashboard } from "@/components/dashboards/admin";
import { EmployeeDashboard } from "@/components/dashboards/employee";

export default function DashboardPage() {
  const { role, now } = useRole();
  // `now` is set after the page loads in the browser, so times always match the user's clock.
  if (!now) return <div className="py-20 text-center text-sm text-slate-400">Loading…</div>;
  if (role === "superadmin") return <SuperAdminDashboard now={now} />;
  if (role === "admin") return <AdminDashboard now={now} />;
  return <EmployeeDashboard key="employee" now={now} />;
}
