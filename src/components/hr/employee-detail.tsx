"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Lock, Pencil, Trash2, Send, Unlock } from "lucide-react";
import type { ProfileChangeRequest } from "@/lib/hr-types";
import { useRole } from "../role-context";
import { useHR } from "../hr-store";
import { age, fmtDate, monthDays } from "@/lib/dates";
import { OFFICE_POLICY } from "@/lib/policy";
import { pkr } from "@/lib/format";
import { Badge, Card } from "../ui";
import { Button, Field, Input, Loading, Modal, Select } from "../forms";
import { Avatar, StageBadge } from "./common";
import { useActor } from "../crm/common";
import { useOffice } from "../office-store";
import { DocumentsEditor } from "./documents";
import { BANKS, EmployeeForm } from "./employee-form";

function Row({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-2 py-1.5 text-[13px]">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-navy-900">{value || <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}

const CHANGE_FIELDS: ProfileChangeRequest["field"][] = ["Contact #", "WhatsApp #", "Email", "Present Address", "Emergency Contact", "Salary Bank"];

export function EmployeeDetail({ id, self = false }: { id: string; self?: boolean }) {
  const { role, now, me, isOwner, accounts } = useRole();
  const { can, inScope, seesSalary } = useActor();
  const office = useOffice();
  const hr = useHR();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [change, setChange] = useState<{ field: ProfileChangeRequest["field"]; value: string }>({ field: "Contact #", value: "" });
  const [bank, setBank] = useState({ name: "Meezan Bank", account: "", iban: "", city: "" });
  const ibanBad = !!bank.iban && !/^PK\d{2}[A-Z]{4}\d{16}$/.test(bank.iban);
  const bankReady = !!bank.account.trim() && !!bank.iban && !ibanBad;
  const [saved, setSaved] = useState("");

  if (!hr || !now) return <Loading />;
  const e = hr.employee(id);
  if (!e) {
    return <Card><div className="py-10 text-center text-sm text-slate-500">Employee not found. <Link href="/hrm/employees" className="text-brand-600">Back to list</Link></div></Card>;
  }

  // The Super Admin can also fill in their own card; everyone else asks for a change.
  const canEdit = can("hrm/employees", 2) && inScope("hrm/employees", [e.id]) && (!self || isOwner);
  const isFull = can("hrm/employees", 3);
  const showMoney = seesSalary || e.id === me;
  const account = accounts[e.id];

  if (editing) {
    return (
      <>
        <button onClick={() => setEditing(false)} className="mb-3 flex items-center gap-1 text-xs text-slate-500 hover:text-navy-800"><ArrowLeft size={13} /> Back to profile</button>
        <h1 className="mb-5 text-xl font-semibold text-navy-900">Edit {e.name}</h1>
        <EmployeeForm
          initial={e} role={role} now={now} today={hr.today}
          onCancel={() => setEditing(false)}
          onSave={(d) => { hr.saveEmployee({ ...e, ...d, id: e.id }); setEditing(false); setSaved("Profile saved"); }}
        />
      </>
    );
  }

  const days = monthDays(now.getFullYear(), now.getMonth()).filter((d) => d <= hr.today);
  const statuses = days.map((d) => hr.statusOf(e.id, d));
  const count = (s: string) => statuses.filter((x) => x === s).length;
  const myChanges = hr.profileChanges.filter((c) => c.employeeId === e.id);

  return (
    <>
      {!self && (
        <Link href="/hrm/employees" className="mb-3 flex w-fit items-center gap-1 text-xs text-slate-500 hover:text-navy-800"><ArrowLeft size={13} /> All employees</Link>
      )}

      {saved && <div className="mb-4 rounded-lg bg-emerald-50 px-4 py-2 text-[13px] text-emerald-800">{saved}</div>}

      <div className="mb-5 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <Avatar name={e.name} src={e.picture} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold text-navy-900">{e.name}</h1>
          <div className="text-[13px] text-slate-500">{e.designation} · {e.department} · {e.id}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Badge color={e.filingStatus === "Active" ? "green" : "red"}>{e.filingStatus}</Badge>
            <Badge>{e.employmentType}</Badge>
            <Badge>Joined {fmtDate(e.joiningDate)}</Badge>
          </div>
        </div>
        <div className="flex gap-2">
          {self && <Button variant="secondary" onClick={() => setChangeOpen(true)}><Send size={14} /> Request a change</Button>}
          {canEdit && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil size={14} /> Edit</Button>}
          {role === "superadmin" && isOwner && !self && accounts[e.id]?.profileId !== "superadmin" && <Button variant="secondary" className="!text-rose-600" onClick={() => setConfirmDelete(true)}><Trash2 size={14} /> Delete</Button>}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Personal information">
          <dl>
            <Row label="Father name" value={e.fatherName} />
            <Row label="CNIC #" value={e.cnic} />
            <Row label="Date of birth" value={e.dob ? `${fmtDate(e.dob)} (${age(e.dob, now)} years)` : "—"} />
            <Row label="Contact #" value={e.phone} />
            <Row label="WhatsApp #" value={e.whatsapp} />
            <Row label="Email" value={e.email} />
            <Row label="Last education" value={e.lastEducation} />
          </dl>
        </Card>

        <Card title="Address & emergency">
          <dl>
            <Row label="Present address" value={e.presentAddress} />
            <Row label="Permanent address" value={e.permanentAddress} />
            <Row label="City" value={e.city} />
            <Row label="Emergency contact" value={e.emergencyContact} />
            <Row label="Reports to" value={e.supervisorId ? hr.nameOf(e.supervisorId) : "— (leave goes to Admin)"} />
            {account && <Row label="Login" value={<span>{account.userId}{account.suspended && <> · <Badge color="red">Suspended</Badge></>}</span>} />}
          </dl>
        </Card>

        {showMoney ? <Card title="Bank & salary">
          <dl>
            <Row label="Bank" value={e.bankName} />
            <Row label="Account #" value={e.accountNo} />
            <Row label="Bank city" value={e.bankCity} />
            <Row label="IBAN #" value={<span className="break-all">{e.iban}</span>} />
            <Row
              label="Basic salary"
              value={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="tabular whitespace-nowrap font-medium">{pkr(e.basicSalary)}</span>
                  {e.salaryLocked ? <Badge><Lock size={10} className="mr-1" />Locked</Badge> : <Badge color="amber">Not locked</Badge>}
                  {isOwner && (
                    <button className="text-xs text-brand-600 hover:underline print:hidden" onClick={() => hr.saveEmployee({ ...e, salaryLocked: !e.salaryLocked })}>
                      {e.salaryLocked ? <><Unlock size={11} className="inline" /> Unlock</> : <><Lock size={11} className="inline" /> Lock</>}
                    </button>
                  )}
                </span>
              }
            />
          </dl>
        </Card> : (
          <Card title="Bank & salary">
            <div className="flex items-center gap-2 py-4 text-[13px] text-slate-500"><Lock size={14} /> Salary and bank details are only visible to people allowed to see salaries.</div>
          </Card>
        )}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card title="Documents" className="xl:col-span-2">
          <DocumentsEditor
            docs={e.documents}
            today={hr.today}
            canUpload={canEdit}
            canVerify={isFull}
            canRemove={canEdit}
            onAdd={(d) => hr.addDocument(e.id, d)}
            onRemove={(docId) => hr.removeDocument(e.id, docId)}
            onVerify={(docId, v) => hr.verifyDocument(e.id, docId, v)}
          />
        </Card>

        <Card title={`Attendance · ${now.toLocaleDateString("en-PK", { month: "long" })}`} action={{ label: "Monthly report", href: `/hrm/attendance/report/${e.id}` }}>
          <div className="grid grid-cols-2 gap-3 text-[13px]">
            {[["Present", count("present"), "text-emerald-600"], ["Late", count("late"), "text-amber-600"], ["Absent", count("absent") - (hr.statusOf(e.id, hr.today) === "absent" ? 1 : 0), "text-rose-600"], ["On leave", count("leave"), "text-sky-600"]].map(([l, n, c]) => (
              <div key={l as string} className="rounded-lg bg-slate-50 px-3 py-2">
                <div className="text-xs text-slate-500">{l}</div>
                <div className={`tabular text-lg font-semibold ${c}`}>{n}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 text-xs font-medium text-slate-500">Leave used in {now.getFullYear()}</div>
          <dl className="mt-1">
            {(["Casual", "Sick", "Annual"] as const).map((t) => (
              <Row key={t} label={t} value={<span className="tabular">{hr.leaveUsed(e.id, t, now.getFullYear())} of {OFFICE_POLICY.leaveEntitlement[t]} days</span>} />
            ))}
          </dl>
        </Card>
      </div>

      {self && myChanges.length > 0 && (
        <Card title="My change requests" className="mt-4">
          <ul className="divide-y divide-navy-50">
            {myChanges.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2 text-[13px]">
                <span><span className="font-medium">{c.field}</span> → {c.newValue}</span>
                <StageBadge stage={c.stage} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {confirmDelete && (
        <Modal
          title="Delete employee permanently?"
          onClose={() => setConfirmDelete(false)}
          footer={<>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => { hr.deleteEmployee(e.id); router.push("/hrm/employees"); }}>Delete permanently</Button>
          </>}
        >
          <p className="text-[13px] text-slate-600">
            This removes {e.name}&apos;s profile, documents, attendance and leave records. It can&apos;t be undone.
            To keep the history, set Filing status to <b>In-Active</b> instead.
          </p>
        </Modal>
      )}

      {changeOpen && (
        <Modal
          title="Request a profile change"
          onClose={() => setChangeOpen(false)}
          footer={<>
            <Button variant="secondary" onClick={() => setChangeOpen(false)}>Cancel</Button>
            <Button disabled={change.field === "Salary Bank" ? !bankReady : !change.value.trim()} onClick={() => {
              const isBank = change.field === "Salary Bank";
              hr.requestProfileChange({ employeeId: e.id, field: change.field, newValue: isBank ? [bank.name, bank.account.trim(), bank.iban, bank.city.trim()].join(" | ") : change.value.trim() });
              setChangeOpen(false); setChange({ field: "Contact #", value: "" }); setBank({ name: "Meezan Bank", account: "", iban: "", city: "" });
              setSaved(isBank ? "Salary Bank request sent to the Super Admin" : "Change request sent to Admin");
            }}>Send request</Button>
          </>}
        >
          <div className="space-y-3">
            <Field label="What do you want to change?">
              <Select value={change.field} onChange={(ev) => setChange({ ...change, field: ev.target.value as ProfileChangeRequest["field"] })} options={CHANGE_FIELDS} />
            </Field>
            {change.field === "Salary Bank" ? (
              <>
                <Field label="Bank name"><Select value={bank.name} onChange={(ev) => setBank({ ...bank, name: ev.target.value })} options={BANKS} /></Field>
                <Field label="Account no"><Input value={bank.account} onChange={(ev) => setBank({ ...bank, account: ev.target.value })} /></Field>
                <Field label="IBAN #" error={ibanBad ? "IBAN is 24 characters, e.g. PK36SONE0001234567890123" : undefined}>
                  <Input value={bank.iban} invalid={ibanBad} placeholder="PK36SONE0001234567890123" onChange={(ev) => setBank({ ...bank, iban: ev.target.value.toUpperCase().replace(/\s/g, "") })} />
                </Field>
                <Field label="Bank city"><Input value={bank.city} onChange={(ev) => setBank({ ...bank, city: ev.target.value })} /></Field>
                <p className="text-xs text-slate-500">Only the Super Admin can approve a new Salary Bank. Until then salary goes to your current bank.</p>
              </>
            ) : (
              <Field label="New value"><Input value={change.value} onChange={(ev) => setChange({ ...change, value: ev.target.value })} /></Field>
            )}
            <p className="text-xs text-slate-500">Admin reviews the request. Your profile updates once it is approved. Requested by {hr.nameOf(me)}.</p>
          </div>
        </Modal>
      )}
    </>
  );
}
