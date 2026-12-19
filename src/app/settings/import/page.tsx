"use client";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Download, Lock, Upload, Users, Contact } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useHR } from "@/components/hr-store";
import { useCRM } from "@/components/crm-store";
import { useActor, downloadCsv, parseCsv } from "@/components/crm/common";
import { validateClient, type ClientDraft } from "@/components/crm/client-form";
import { Button, Loading } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";
import type { EmployeeProfile } from "@/lib/hr-types";
import { ymd } from "@/lib/dates";

const DEPTS = ["Sales", "Support", "Operations", "Accounts", "HR", "Reception"] as const;
const EMP_COLS = ["Name", "Father Name", "CNIC", "Date of Birth", "Phone", "WhatsApp", "Email", "Department", "Designation", "Joining Date", "Employment Type", "Basic Salary", "Bank Name", "Account No", "IBAN", "City", "Present Address", "Permanent Address", "Emergency Contact", "Last Education"];
const EMP_EXAMPLE = ["Ali Raza", "Muhammad Raza", "35202-1234567-1", "1998-05-14", "0300-1234567", "0300-1234567", "ali@example.com", "Sales", "Sales Executive", "2026-01-02", "Full time", "45000", "Meezan Bank", "0123456789", "PK36MEZN0001230123456789", "Lahore", "House 1, Street 2, Johar Town", "Same", "0301-7654321", "BBA"];
const CLIENT_COLS: (keyof ClientDraft)[] = ["name", "phone", "whatsapp", "cnic", "city", "address", "businessName", "businessPhone", "businessAddress"];
const CLIENT_LABELS = ["Customer Name", "Customer Contact #", "Customer WhatsApp #", "Customer CNIC #", "Customer City", "Address", "Business Name", "Business Contact #", "Business Address"];
const TYPES = ["Full time", "Contract", "Internship", "Temporary"];

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const phoneOk = (s: string) => /^03\d{2}-?\d{7}$/.test(s);
const fixPhone = (s: string) => (/^03\d{9}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4)}` : s);


function ClearSample() {
  const [word, setWord] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/admin/clear-sample", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: word }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg(j.error || "Could not clear."); setBusy(false); return; }
      setMsg("Done. Reloading…");
      setTimeout(() => window.location.reload(), 800);
    } catch { setMsg("Could not clear. Check the internet and try again."); setBusy(false); }
  };
  return (
    <Card className="border-rose-200">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600"><Trash2 size={18} /></span>
        <div className="text-sm text-slate-700">
          <p className="font-semibold text-navy-900">Clear sample data</p>
          <p>Removes the sample employees, clients, leads, tickets, invoices, payroll and requests. Keeps your Super Admin login, roles, office policy, price list and holidays. Do this <b>once</b>, before adding real data.</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input value={word} onChange={(e) => setWord(e.target.value)} placeholder="Type CLEAR" data-testid="clear-word" className="h-9 w-36 rounded-lg border border-slate-300 px-3 text-sm" />
        <Button onClick={run} disabled={word !== "CLEAR" || busy} data-testid="clear-btn"><Trash2 size={15} /> Clear sample data</Button>
        {msg && <span className="text-xs text-slate-600" role="status">{msg}</span>}
      </div>
    </Card>
  );
}

export default function ImportPage() {
  const r = useRole();
  const hr = useHR();
  const crm = useCRM();
  const a = useActor();
  const empFile = useRef<HTMLInputElement>(null);
  const cliFile = useRef<HTMLInputElement>(null);
  const [empMsg, setEmpMsg] = useState<{ ok: string; bad: string[] } | null>(null);
  const [cliMsg, setCliMsg] = useState<{ ok: string; bad: string[] } | null>(null);

  if (!r.now || !hr || !crm) return <Loading />;
  if (!a.can("settings/import")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />Only the Super Admin can import data.</div></Card>;

  const read = async (f: File) => {
    const t = parseCsv((await f.text()).replace(/^\uFEFF/, ""));
    const head = (t[0] ?? []).map((h) => h.trim().toLowerCase());
    return { head, rows: t.slice(1).filter((x) => x.some((c) => c.trim())) };
  };

  const importEmployees = async (f?: File) => {
    if (!f) return;
    const { head, rows } = await read(f);
    const col = (name: string) => head.indexOf(name.toLowerCase());
    if (col("Name") < 0 || col("Department") < 0) { setEmpMsg({ ok: "", bad: ['The first row must have the column names. "Name" and "Department" are required – download the template.'] }); return; }
    const cnics = new Set(hr.employees.map((e) => e.cnic));
    const good: Omit<EmployeeProfile, "id">[] = [];
    const bad: string[] = [];
    rows.forEach((row, i) => {
      const g = (name: string) => (col(name) >= 0 ? (row[col(name)] ?? "").trim() : "");
      const line = `Row ${i + 2}`;
      const dept = DEPTS.find((d) => d.toLowerCase() === g("Department").toLowerCase());
      const phone = fixPhone(g("Phone"));
      const salary = Number(g("Basic Salary").replace(/[, ]/g, "") || 0);
      const errs: string[] = [];
      if (!g("Name")) errs.push("name missing");
      if (!dept) errs.push(`department must be one of ${DEPTS.join(", ")}`);
      if (phone && !phoneOk(phone)) errs.push("phone must be 0300-1234567");
      if (g("CNIC") && !/^\d{5}-\d{7}-\d$/.test(g("CNIC"))) errs.push("CNIC must be 35202-1234567-1");
      if (g("CNIC") && cnics.has(g("CNIC"))) errs.push("CNIC already exists");
      if (g("Date of Birth") && !isDate(g("Date of Birth"))) errs.push("date of birth must be YYYY-MM-DD");
      if (g("Joining Date") && !isDate(g("Joining Date"))) errs.push("joining date must be YYYY-MM-DD");
      if (Number.isNaN(salary) || salary < 0) errs.push("salary must be a number");
      if (errs.length) { bad.push(`${line}: ${errs.join("; ")}`); return; }
      if (g("CNIC")) cnics.add(g("CNIC"));
      const type = TYPES.find((t) => t.toLowerCase() === g("Employment Type").toLowerCase()) ?? "Full time";
      good.push({
        name: g("Name"), department: dept!, designation: g("Designation") || "Staff",
        fatherName: g("Father Name"), cnic: g("CNIC"), dob: g("Date of Birth"), phone, whatsapp: fixPhone(g("WhatsApp")) || phone, email: g("Email"),
        lastEducation: g("Last Education"), presentAddress: g("Present Address"), permanentAddress: g("Permanent Address") || g("Present Address"),
        city: g("City") || "Lahore", emergencyContact: g("Emergency Contact"), joiningDate: g("Joining Date") || ymd(r.now!),
        documents: [], filingStatus: "Active", employmentType: type as EmployeeProfile["employmentType"],
        bankName: g("Bank Name"), accountNo: g("Account No"), bankCity: g("City") || "Lahore", iban: g("IBAN"),
        basicSalary: salary, salaryLocked: true,
      });
    });
    const ids = good.length ? hr.importEmployees(good) : [];
    ids.forEach((id) => r.ensureAccount(id));
    setEmpMsg({ ok: `Added ${ids.length} employee${ids.length === 1 ? "" : "s"}${ids.length ? ` (${ids[0]}${ids.length > 1 ? ` – ${ids[ids.length - 1]}` : ""}). Each gets a General Staff login – set their access in Roles & Access.` : "."}`, bad });
    if (empFile.current) empFile.current.value = "";
  };

  const importClients = async (f?: File) => {
    if (!f) return;
    const { head, rows } = await read(f);
    const idx = CLIENT_COLS.map((k, i) => { const x = head.indexOf(CLIENT_LABELS[i].toLowerCase()); return x >= 0 ? x : head.indexOf(k.toLowerCase()); });
    if (idx[0] < 0 || idx[1] < 0) { setCliMsg({ ok: "", bad: ['"Customer Name" and "Customer Contact #" columns are required – download the template.'] }); return; }
    const have = new Set(crm.clients.map((c) => c.phone));
    const good: ClientDraft[] = [];
    const bad: string[] = [];
    rows.forEach((row, i) => {
      const d = Object.fromEntries(CLIENT_COLS.map((k, j) => [k, (idx[j] >= 0 ? row[idx[j]] ?? "" : "").trim()])) as ClientDraft;
      d.phone = fixPhone(d.phone); d.whatsapp = fixPhone(d.whatsapp ?? "");
      if (!d.city) d.city = "Lahore";
      const errs = Object.values(validateClient(d));
      if (have.has(d.phone)) errs.push("phone already exists");
      if (errs.length) bad.push(`Row ${i + 2}: ${errs.join("; ")}`);
      else { have.add(d.phone); good.push(d); }
    });
    const n = good.length ? crm.importClients(good) : 0;
    setCliMsg({ ok: `Added ${n} client${n === 1 ? "" : "s"}.`, bad });
    if (cliFile.current) cliFile.current.value = "";
  };

  const Result = ({ m }: { m: { ok: string; bad: string[] } | null }) => !m ? null : (
    <div className="mt-3 space-y-2 text-sm">
      {m.ok && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">{m.ok}</p>}
      {m.bad.length > 0 && <div className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800"><p className="font-semibold">{m.bad.length} row{m.bad.length === 1 ? "" : "s"} skipped:</p><ul className="mt-1 max-h-40 list-disc overflow-auto pl-5 text-xs">{m.bad.map((b, i) => <li key={i}>{b}</li>)}</ul></div>}
    </div>
  );

  return (
    <>
      <PageHeader title="Import Data" subtitle="Add your existing staff and customers in one go – use this once at go-live" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Employees" action={undefined}>
          <div className="flex items-start gap-3"><Users className="mt-0.5 shrink-0 text-blue-500" />
            <div className="text-sm text-slate-700">
              <p>1. Download the template and fill one row per employee in Excel.</p>
              <p>2. Save as <b>CSV</b>, then upload. Dates as <b>YYYY-MM-DD</b>, phone as <b>0300-1234567</b>.</p>
              <p className="mt-1 text-xs text-slate-500">Departments: {DEPTS.join(", ")}. Salaries are locked so only the Super Admin can change them.</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => downloadCsv("employees-template.csv", EMP_COLS, [EMP_EXAMPLE])}><Download size={15} /> Template</Button>
            <Button onClick={() => empFile.current?.click()}><Upload size={15} /> Upload employees CSV</Button>
            <input ref={empFile} type="file" accept=".csv,text/csv" className="hidden" data-testid="emp-file" onChange={(e) => importEmployees(e.target.files?.[0])} />
          </div>
          <Result m={empMsg} />
        </Card>
        <Card title="Clients">
          <div className="flex items-start gap-3"><Contact className="mt-0.5 shrink-0 text-sky-500" />
            <div className="text-sm text-slate-700">
              <p>Same steps for customers. Name and contact number are required; rows with a number already in the portal are skipped.</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => downloadCsv("clients-template.csv", CLIENT_LABELS, [["Ahmed Khan", "0321-1234567", "0321-1234567", "35202-7654321-3", "Lahore", "Model Town", "Khan Traders", "042-35123456", "Hall Road"]])}><Download size={15} /> Template</Button>
            <Button onClick={() => cliFile.current?.click()}><Upload size={15} /> Upload clients CSV</Button>
            <input ref={cliFile} type="file" accept=".csv,text/csv" className="hidden" data-testid="cli-file" onChange={(e) => importClients(e.target.files?.[0])} />
          </div>
          <Result m={cliMsg} />
        </Card>
        {r.remoteMode && !r.emptyStart && <ClearSample />}
      </div>
    </>
  );
}
