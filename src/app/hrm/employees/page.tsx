"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Search, Download, ChevronRight } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useHR } from "@/components/hr-store";
import { Avatar, StageBadge } from "@/components/hr/common";
import { missingDocs } from "@/components/hr/documents";
import { EmployeeDetail } from "@/components/hr/employee-detail";
import { Button, Input, Loading, Select } from "@/components/forms";
import { Badge, Card, PageHeader } from "@/components/ui";
import { CURRENT_EMPLOYEE_ID } from "@/lib/data";
import { fmtDate } from "@/lib/dates";

const DEPTS = ["All departments", "Sales", "Support", "Operations", "Accounts", "HR", "Reception"];

export default function EmployeesPage() {
  const { role } = useRole();
  const hr = useHR();
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("All departments");
  const [status, setStatus] = useState("Active");
  const [type, setType] = useState("All types");

  const rows = useMemo(() => {
    if (!hr) return [];
    const s = q.trim().toLowerCase();
    return hr.employees.filter((e) =>
      (!s || [e.name, e.cnic, e.phone, e.designation, e.id].some((v) => v.toLowerCase().includes(s))) &&
      (dept === "All departments" || e.department === dept) &&
      (status === "All" || e.filingStatus === status) &&
      (type === "All types" || e.employmentType === type),
    );
  }, [hr, q, dept, status, type]);

  if (role === "employee") return <EmployeeDetail id={CURRENT_EMPLOYEE_ID} self />;
  if (!hr) return <Loading />;

  const pendingChanges = hr.profileChanges.filter((c) => c.stage === "pending_l1");

  const exportCsv = () => {
    const cols = ["id", "name", "fatherName", "cnic", "dob", "phone", "whatsapp", "email", "department", "designation", "employmentType", "filingStatus", "joiningDate", "city", "bankName", "iban", "basicSalary"] as const;
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `employees-${hr.today}.csv`;
    a.click();
  };

  return (
    <>
      <PageHeader
        title="Employee Profiles"
        subtitle={`${hr.employees.filter((e) => e.filingStatus === "Active").length} active employees`}
        right={
          <div className="flex gap-2">
            {role === "superadmin" && <Button variant="secondary" onClick={exportCsv}><Download size={14} /> Export CSV</Button>}
            <Link href="/hrm/employees/new"><Button><Plus size={14} /> Add employee</Button></Link>
          </div>
        }
      />

      {pendingChanges.length > 0 && (
        <Card title={`Profile change requests (${pendingChanges.length})`} className="mb-4">
          <ul className="divide-y divide-slate-100">
            {pendingChanges.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-2 text-[13px]">
                <div className="min-w-0 flex-1">
                  <span className="font-medium text-slate-800">{hr.nameOf(c.employeeId)}</span>
                  <span className="text-slate-500"> wants to change {c.field} to </span>
                  <span className="text-slate-800">{c.newValue}</span>
                </div>
                <StageBadge stage={c.stage} />
                <Button size="sm" variant="secondary" onClick={() => hr.decideProfileChange(c.id, "reject")}>Reject</Button>
                <Button size="sm" onClick={() => hr.decideProfileChange(c.id, "approve")}>Approve</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card bodyClass="p-0">
        <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
          <div className="relative min-w-52 flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input placeholder="Search name, CNIC, phone, designation" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
          </div>
          <Select value={dept} onChange={(e) => setDept(e.target.value)} options={DEPTS} className="!w-44" />
          <Select value={type} onChange={(e) => setType(e.target.value)} options={["All types", "Full time", "Contract", "Internship", "Temporary"]} className="!w-36" />
          <Select value={status} onChange={(e) => setStatus(e.target.value)} options={["Active", "In-Active", "All"]} className="!w-32" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Employee</th>
                <th className="px-4 py-2.5 font-medium">Department</th>
                <th className="px-4 py-2.5 font-medium">Contact</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Joined</th>
                <th className="px-4 py-2.5 font-medium">Documents</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((e) => {
                const missing = missingDocs(e.documents);
                const unverified = e.documents.filter((d) => !d.verified).length;
                return (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <Link href={`/hrm/employees/${e.id}`} className="flex items-center gap-3">
                        <Avatar name={e.name} src={e.picture} size={32} />
                        <div>
                          <div className="font-medium text-slate-900">{e.name}</div>
                          <div className="text-xs text-slate-500">{e.designation}</div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{e.department}</td>
                    <td className="tabular px-4 py-2.5 text-slate-600">{e.phone}</td>
                    <td className="px-4 py-2.5 text-slate-600">{e.employmentType}</td>
                    <td className="px-4 py-2.5 text-slate-600">{fmtDate(e.joiningDate)}</td>
                    <td className="px-4 py-2.5">
                      {missing.length ? <Badge color="amber">{missing.length} missing</Badge>
                        : unverified ? <Badge color="amber">{unverified} to verify</Badge>
                        : <Badge color="green">Complete</Badge>}
                    </td>
                    <td className="px-4 py-2.5"><Badge color={e.filingStatus === "Active" ? "green" : "red"}>{e.filingStatus}</Badge></td>
                    <td className="px-2"><Link href={`/hrm/employees/${e.id}`} className="text-slate-400 hover:text-slate-700"><ChevronRight size={16} /></Link></td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={8} className="py-10 text-center text-slate-400">No employees match these filters</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
