"use client";

import { useRef, useState } from "react";
import { Camera, Lock } from "lucide-react";
import type { EmployeeProfile, EmploymentType, FilingStatus } from "@/lib/hr-types";
import type { Employee } from "@/lib/types";
import type { Role } from "@/lib/roles";
import { useRole } from "../role-context";
import { samePhone } from "@/lib/phone";
import { useActor } from "../crm/common";
import { age } from "@/lib/dates";
import { Button, Field, Input, Select, Textarea } from "../forms";
import { Card } from "../ui";
import { Avatar } from "./common";
import { DocumentsEditor } from "./documents";

export type Draft = Omit<EmployeeProfile, "id"> & { id?: string };

const DEPARTMENTS: Employee["department"][] = ["Sales", "Support", "Operations", "Accounts", "HR", "Reception"];
const TYPES: EmploymentType[] = ["Full time", "Contract", "Internship", "Temporary"];
const STATUSES: FilingStatus[] = ["Active", "In-Active"];
export const BANKS = ["Meezan Bank", "HBL", "UBL", "Bank Alfalah", "MCB Bank", "Allied Bank", "Bank Al Habib", "Faysal Bank", "Askari Bank", "Soneri Bank", "Standard Chartered", "Other"];

export function emptyDraft(today: string): Draft {
  return {
    name: "", department: "Sales", designation: "", fatherName: "", cnic: "", dob: "", phone: "", whatsapp: "",
    email: "", lastEducation: "", presentAddress: "", permanentAddress: "", city: "Lahore", emergencyContact: "",
    joiningDate: today, documents: [], filingStatus: "Active", employmentType: "Full time", bankName: "Meezan Bank",
    accountNo: "", bankCity: "Lahore", iban: "", basicSalary: 0, salaryLocked: false,
  };
}

/** 3520212345671 → 35202-1234567-1 */
function formatCnic(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 13);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join("-");
}
/** 03001234567 → 0300-1234567 */
function formatPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
}

export function validate(d: Draft, now: Date, checkSalary = true): Record<string, string> {
  const e: Record<string, string> = {};
  const req = (k: keyof Draft, label: string) => { if (!String(d[k] ?? "").trim()) e[k] = `${label} is required`; };
  req("name", "Name"); req("fatherName", "Father name"); req("designation", "Designation");
  req("presentAddress", "Present address"); req("permanentAddress", "Permanent address"); req("city", "City");
  if (!/^\d{5}-\d{7}-\d$/.test(d.cnic)) e.cnic = "Use format 35202-1234567-1";
  for (const [k, label] of [["phone", "Contact #"], ["whatsapp", "WhatsApp #"], ["emergencyContact", "Emergency contact"]] as const) {
    if (!/^03\d{2}-\d{7}$/.test(d[k])) e[k] = `${label}: use format 0300-1234567`;
  }
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) e.email = "Enter a valid email";
  if (!d.dob) e.dob = "Date of birth is required";
  else if (age(d.dob, now) < 16) e.dob = "Employee must be at least 16";
  if (!d.joiningDate) e.joiningDate = "Joining date is required";
  if (d.iban && !/^PK\d{2}[A-Z]{4}\d{16}$/.test(d.iban)) e.iban = "IBAN is 24 characters, e.g. PK36MEZN0001234567890123";
  if (checkSalary && !(d.basicSalary > 0)) e.basicSalary = "Enter the monthly salary";
  return e;
}

/** Shrinks the picture so it stays small in sample mode. */
function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = 160;
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const s = Math.min(img.width, img.height);
      c.getContext("2d")!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      resolve(c.toDataURL("image/jpeg", 0.8));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export function EmployeeForm({ initial, role, now, today, onSave, onCancel }: {
  initial: Draft; role: Role; now: Date; today: string; onSave: (d: Draft) => void; onCancel: () => void;
}) {
  const [d, setD] = useState<Draft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const pic = useRef<HTMLInputElement>(null);
  const { isOwner } = useRole();
  const { seesSalary, can, employees } = useActor();
  const isSA = role === "superadmin" || isOwner;
  const isFull = can("hrm/employees", 3);
  const salaryLockedForMe = !isSA && initial.salaryLocked;
  const supervisors = employees.filter((x) => x.id !== initial.id && /lead|manager|supervisor|head|ceo/i.test(x.designation));

  // The contact number must be unique: no two employees may share one.
  const check = (x: Draft) => {
    const errs = validate(x, now, seesSalary);
    const other = employees.find((o) => o.id !== initial.id && samePhone(o.phone, x.phone));
    if (other && !errs.phone) errs.phone = `This number already exists (${other.name}).`;
    return errs;
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    const next = { ...d, [k]: v };
    setD(next);
    if (tried) setErrors(check(next));
  };
  const text = (k: keyof Draft) => ({
    value: String(d[k] ?? ""),
    invalid: !!errors[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value as never),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    const errs = check(d);
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.querySelector(`[name="${Object.keys(errs)[0]}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    onSave(d);
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {tried && Object.keys(errors).length > 0 && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-[13px] text-rose-800">
          Please fix {Object.keys(errors).length} field{Object.keys(errors).length > 1 ? "s" : ""} marked in red.
        </div>
      )}

      <Card title="Personal information">
        <div className="mb-5 flex items-center gap-4">
          <Avatar name={d.name || "?"} src={d.picture} size={64} />
          <input ref={pic} type="file" accept="image/*" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) set("picture", await resizeImage(f));
          }} />
          <Button type="button" variant="secondary" onClick={() => pic.current?.click()}><Camera size={14} /> {d.picture ? "Change picture" : "Upload picture"}</Button>
          {d.picture && <Button type="button" variant="ghost" onClick={() => set("picture", undefined)}>Remove</Button>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Employee name *" error={errors.name}><Input name="name" {...text("name")} /></Field>
          <Field label="Father name *" error={errors.fatherName}><Input name="fatherName" {...text("fatherName")} /></Field>
          <Field label="CNIC # *" error={errors.cnic}>
            <Input name="cnic" value={d.cnic} invalid={!!errors.cnic} placeholder="35202-1234567-1" inputMode="numeric" onChange={(e) => set("cnic", formatCnic(e.target.value))} />
          </Field>
          <Field label="Date of birth *" error={errors.dob}><Input name="dob" type="date" {...text("dob")} max={today} /></Field>
          <Field label="Contact # *" error={errors.phone}>
            <Input name="phone" value={d.phone} invalid={!!errors.phone} placeholder="0300-1234567" inputMode="tel" onChange={(e) => set("phone", formatPhone(e.target.value))} />
          </Field>
          <Field label="WhatsApp # *" error={errors.whatsapp}>
            <Input name="whatsapp" value={d.whatsapp} invalid={!!errors.whatsapp} placeholder="0300-1234567" inputMode="tel" onChange={(e) => set("whatsapp", formatPhone(e.target.value))} />
          </Field>
          <Field label="Email address" error={errors.email}><Input name="email" type="email" {...text("email")} /></Field>
          <Field label="Last education"><Input name="lastEducation" {...text("lastEducation")} placeholder="e.g. BBA" /></Field>
        </div>
      </Card>

      <Card title="Address & emergency contact">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Present residential address *" error={errors.presentAddress}>
            <Textarea name="presentAddress" rows={2} value={d.presentAddress} onChange={(e) => set("presentAddress", e.target.value)} />
          </Field>
          <Field label="Permanent address *" error={errors.permanentAddress}>
            <Textarea name="permanentAddress" rows={2} value={d.permanentAddress} onChange={(e) => set("permanentAddress", e.target.value)} />
          </Field>
          <Field label="City of residence *" error={errors.city}><Input name="city" {...text("city")} /></Field>
          <Field label="Emergency contact # *" error={errors.emergencyContact}>
            <Input name="emergencyContact" value={d.emergencyContact} invalid={!!errors.emergencyContact} placeholder="0300-1234567" inputMode="tel" onChange={(e) => set("emergencyContact", formatPhone(e.target.value))} />
          </Field>
        </div>
      </Card>

      <Card title="Employment">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Department"><Select name="department" value={d.department} onChange={(e) => set("department", e.target.value as Draft["department"])} options={DEPARTMENTS} /></Field>
          <Field label="Designation *" error={errors.designation}><Input name="designation" {...text("designation")} placeholder="e.g. Sales Officer" /></Field>
          <Field label="Employment type"><Select name="employmentType" value={d.employmentType} onChange={(e) => set("employmentType", e.target.value as EmploymentType)} options={TYPES} /></Field>
          <Field label="Joining date *" error={errors.joiningDate}><Input name="joiningDate" type="date" {...text("joiningDate")} /></Field>
          <Field label="Filing status" hint={isFull ? undefined : "Needs Full control of Employee Profiles"}>
            <Select name="filingStatus" value={d.filingStatus} disabled={!isFull} onChange={(e) => set("filingStatus", e.target.value as FilingStatus)} options={STATUSES} />
          </Field>
          <Field label="Reports to (supervisor)" hint="First person to approve their leave. Empty = Admin.">
            <Select name="supervisorId" value={d.supervisorId ?? ""} onChange={(e) => set("supervisorId", e.target.value || undefined)}
              options={[{ value: "", label: "No supervisor" }, ...supervisors.map((x) => ({ value: x.id, label: `${x.name} – ${x.designation}` }))]} />
          </Field>
        </div>
      </Card>

      {seesSalary && <Card title="Bank account & salary">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Bank name"><Select name="bankName" value={d.bankName} onChange={(e) => set("bankName", e.target.value)} options={BANKS} /></Field>
          <Field label="Account #"><Input name="accountNo" {...text("accountNo")} inputMode="numeric" /></Field>
          <Field label="Bank city"><Input name="bankCity" {...text("bankCity")} /></Field>
          <Field label="IBAN #" error={errors.iban}>
            <Input name="iban" value={d.iban} invalid={!!errors.iban} placeholder="PK36MEZN0001234567890123" onChange={(e) => set("iban", e.target.value.toUpperCase().replace(/\s/g, ""))} />
          </Field>
          <Field
            label="Basic monthly salary (Rs) *"
            error={errors.basicSalary}
            hint={salaryLockedForMe ? "Locked by Super Admin" : !isSA ? "Super Admin will review and lock" : undefined}
          >
            <Input
              name="basicSalary" type="number" min={0} step={500} disabled={salaryLockedForMe}
              value={d.basicSalary || ""} invalid={!!errors.basicSalary}
              onChange={(e) => set("basicSalary", Number(e.target.value))}
            />
          </Field>
          {isSA && (
            <label className="flex items-center gap-2 self-end pb-2 text-[13px] text-slate-700">
              <input type="checkbox" checked={d.salaryLocked} onChange={(e) => set("salaryLocked", e.target.checked)} className="h-4 w-4 accent-brand-600" />
              <Lock size={13} /> Lock salary (Admin can&apos;t change it)
            </label>
          )}
        </div>
      </Card>}

      <Card title="Documents">
        <DocumentsEditor
          docs={d.documents}
          today={today}
          canUpload
          canVerify={isSA}
          canRemove
          onAdd={(doc) => set("documents", [...d.documents, { ...doc, id: `new-${Date.now()}` }])}
          onRemove={(id) => set("documents", d.documents.filter((x) => x.id !== id))}
          onVerify={(id, v) => set("documents", d.documents.map((x) => (x.id === id ? { ...x, verified: v } : x)))}
        />
      </Card>

      <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 -mx-4 flex justify-end gap-2 border-t border-navy-100 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:bottom-0">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit">{initial.id ? "Save changes" : "Add employee"}</Button>
      </div>
    </form>
  );
}
