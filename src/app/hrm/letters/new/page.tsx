"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Lock, RefreshCw } from "lucide-react";
import { usePayroll } from "@/components/payroll-store";
import { useBilling } from "@/components/billing-store";
import { useHR } from "@/components/hr-store";
import { useRole } from "@/components/role-context";
import { useActor, PersonSelect } from "@/components/crm/common";
import { Button, Field, Input, Loading, Select, Textarea } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";
import { LETTER_TYPES, SA_ONLY, monthLabel, type LetterType } from "@/lib/payroll-types";
import { letterBody, letterSubject, type LetterFields } from "@/lib/letter-templates";
import { ymd } from "@/lib/dates";

export default function NewLetterPage() {
  const p = usePayroll();
  const b = useBilling();
  const hr = useHR();
  const r = useRole();
  const { me, can, employees } = useActor();
  const router = useRouter();
  const [type, setType] = useState<LetterType>("Warning");
  const [employeeId, setEmployeeId] = useState("");
  const [date, setDate] = useState("");
  const [effective, setEffective] = useState("");
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState(0);
  const [month, setMonth] = useState("");
  const [newDesignation, setNewDesignation] = useState("");
  const [customTitle, setCustomTitle] = useState("");
  const [salary, setSalary] = useState(0);
  const [suspendLogin, setSuspendLogin] = useState(true);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [edited, setEdited] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => { if (r.now && !date) { const t = ymd(r.now); setDate(t); setEffective(t); setMonth(t.slice(0, 7)); } }, [r.now, date]);
  const e = hr?.employee(employeeId);
  const fields: LetterFields | null = e && b ? {
    name: e.name, designation: e.designation, department: e.department, company: b.settings.company.name,
    effective, salary: r.seesSalary && salary ? salary : undefined, newDesignation, amount, monthLabel: month ? monthLabel(month) : "", reason, customSubject: customTitle,
  } : null;
  const regen = () => { if (fields) { setSubject(letterSubject(type, fields)); setBody(letterBody(type, fields)); setEdited(false); } };
  // Keep the wording in step with the fields until the user edits it by hand.
  useEffect(() => { if (!edited) regen(); }, [type, employeeId, effective, reason, amount, month, newDesignation, salary, customTitle]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p || !b || !hr || !r.now) return <Loading />;
  if (!can("hrm/letters", 2)) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You can&apos;t make HR letters.</div></Card>;
  const isSA = r.role === "superadmin";
  const needsSA = SA_ONLY.includes(type) && !isSA;
  const errs = {
    employeeId: !employeeId ? "Choose the employee" : "",
    reason: ["Warning", "Fine", "Termination"].includes(type) && !reason.trim() ? "Write the reason" : "",
    amount: type === "Fine" && !(amount > 0) ? "Enter the fine amount" : "",
    newDesignation: type === "Promotion" && !newDesignation.trim() ? "Write the new designation" : "",
    title: type === "Other" && !customTitle.trim() && !subject.trim() ? "Write the letter title" : "",
    body: !body.trim() ? "The letter can't be empty" : "",
  };
  const save = () => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    const id = p.createLetter({
      type, employeeId, date, subject: subject.trim(), body: body.trim(), createdById: me,
      amount: type === "Fine" ? amount : undefined, month: type === "Fine" ? month : undefined,
      newDesignation: type === "Promotion" ? newDesignation.trim() : undefined,
      newSalary: type === "Promotion" && r.seesSalary && salary ? salary : undefined,
      effective: ["Offer", "Promotion", "Termination"].includes(type) ? effective : undefined,
      suspendLogin: type === "Termination" ? suspendLogin : undefined,
    }, isSA);
    router.push(`/hrm/letters/${id}`);
  };

  return (
    <>
      <Link href="/hrm/letters" className="mb-3 flex w-fit items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> HR Documents</Link>
      <PageHeader title="New HR letter" subtitle={needsSA ? "Promotion and termination letters go to the Super Admin for approval before they are issued." : "The letter is issued as soon as you save it and the employee is notified."} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Details">
          <div className="space-y-3">
            <Field label="Type"><Select value={type} onChange={(x) => setType(x.target.value as LetterType)} options={LETTER_TYPES} /></Field>
            <Field label="Employee *" error={tried ? errs.employeeId : ""}>
              <PersonSelect value={employeeId} onChange={(v) => { setEmployeeId(v); const em = hr.employee(v); if (em) { setSalary(em.basicSalary); setNewDesignation(""); } }} people={employees.map((x) => ({ id: x.id, name: `${x.name} – ${x.designation}` }))} allLabel="Choose…" />
            </Field>
            <Field label="Letter date"><Input type="date" value={date} onChange={(x) => setDate(x.target.value)} /></Field>
            {["Offer", "Promotion", "Termination"].includes(type) && (
              <Field label={type === "Termination" ? "Last working day" : type === "Offer" ? "Joining date" : "Effective from"}><Input type="date" value={effective} onChange={(x) => setEffective(x.target.value)} /></Field>
            )}
            {type === "Other" && <Field label="Letter title *" error={tried ? errs.title : ""} hint="Shown as the subject on the letter and in the list"><Input value={customTitle} onChange={(x) => setCustomTitle(x.target.value)} placeholder="e.g. Experience Letter" /></Field>}
            {type === "Promotion" && <Field label="New designation *" error={tried ? errs.newDesignation : ""}><Input value={newDesignation} onChange={(x) => setNewDesignation(x.target.value)} /></Field>}
            {(type === "Promotion" || type === "Offer") && r.seesSalary && (
              <Field label={type === "Promotion" ? "New basic salary (Rs)" : "Basic salary (Rs)"} hint={type === "Promotion" ? "Updated in the employee profile when issued" : undefined}>
                <Input type="number" min={0} value={salary || ""} onChange={(x) => setSalary(Number(x.target.value))} />
              </Field>
            )}
            {(type === "Promotion" || type === "Offer") && !r.seesSalary && <p className="text-xs text-slate-500">Salary is not shown to you. {type === "Promotion" ? "The Super Admin adds it when approving." : "The letter refers to the salary as discussed."}</p>}
            {type === "Fine" && <>
              <Field label="Fine amount (Rs) *" error={tried ? errs.amount : ""}><Input type="number" min={1} value={amount || ""} onChange={(x) => setAmount(Number(x.target.value))} /></Field>
              <Field label="Deduct from salary of" hint="Added to that month's payroll"><Input type="month" value={month} onChange={(x) => setMonth(x.target.value)} /></Field>
            </>}
            {["Warning", "Fine", "Termination"].includes(type) && (
              <Field label="Reason *" error={tried ? errs.reason : ""}><Textarea rows={3} value={reason} onChange={(x) => setReason(x.target.value)} /></Field>
            )}
            {type === "Termination" && (
              <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={suspendLogin} onChange={(x) => setSuspendLogin(x.target.checked)} /> Also mark In-Active and suspend the portal login</label>
            )}
          </div>
        </Card>
        <Card title="Letter text" className="xl:col-span-2">
          <div className="space-y-3">
            <Field label="Subject"><Input value={subject} onChange={(x) => { setSubject(x.target.value); setEdited(true); }} /></Field>
            <Field label="Text" error={tried ? errs.body : ""}><Textarea rows={14} value={body} onChange={(x) => { setBody(x.target.value); setEdited(true); }} /></Field>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={regen} disabled={!fields}><RefreshCw size={14} /> Reset to standard text</Button>
              <Button className="ml-auto" onClick={save}>{needsSA ? "Send to Super Admin" : "Issue letter"}</Button>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
