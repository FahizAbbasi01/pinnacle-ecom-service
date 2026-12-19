"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, CheckCheck, X } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useHR } from "@/components/hr-store";
import { useOps } from "@/components/ops-store";
import { useBilling } from "@/components/billing-store";
import { usePayroll } from "@/components/payroll-store";
import { useOffice } from "@/components/office-store";
import { useActor, Pills } from "@/components/crm/common";
import { StageBadge } from "@/components/hr/common";
import { Button, Loading, Modal, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { canActOn } from "@/lib/approvals";
import { fmtDate } from "@/lib/dates";
import { pkr } from "@/lib/format";
import type { RequestStage } from "@/lib/hr-types";

type Item = {
  key: string;
  kind: string;
  who: string;
  title: string;
  detail?: string;
  amount?: number;
  when: string;
  link: string;
  /** Rejecting needs a short reason. */
  approve: () => void;
  reject: (note: string) => void;
};
type Mine = { key: string; kind: string; title: string; when: string; stage: RequestStage | "pending_sa_x" | string; link: string };

const short = (s: string) => (s && s.length > 10 ? s.slice(0, 10) : s);
const day = (s: string) => (s ? fmtDate(short(s), { day: "numeric", month: "short" }) : "");

export default function ApprovalsPage() {
  const r = useRole();
  const hr = useHR();
  const ops = useOps();
  const b = useBilling();
  const pay = usePayroll();
  const office = useOffice();
  const { me, isSA, nameOf, can, scope } = useActor();
  const [tab, setTab] = useState<"todo" | "mine">("todo");
  const [rej, setRej] = useState<{ item: Item; note: string } | null>(null);
  if (!hr || !ops || !b || !pay) return <Loading />;

  const who = { id: me, panel: r.role, canApprove: r.canApprove };
  const supOf = (id: string) => ({ id, supervisorId: hr.employee(id)?.supervisorId });
  const todo: Item[] = [];

  for (const l of hr.leaves) {
    if (!canActOn(l.stage, who, supOf(l.employeeId))) continue;
    const short_ = l.type === "Short Leave";
    todo.push({
      key: `LV${l.id}`, kind: short_ ? "Short leave" : "Leave", who: nameOf(l.employeeId),
      title: short_ ? `${l.hours ?? ""}, ${day(l.from)}` : `${l.type} leave, ${day(l.from)}${l.to !== l.from ? ` – ${day(l.to)}` : ""}`,
      detail: l.reason, when: l.submittedAt, link: "/hrm/attendance",
      approve: () => hr.decideLeave(l.id, "approve", me), reject: (n) => hr.decideLeave(l.id, "reject", me, n),
    });
  }
  for (const c of hr.corrections) {
    if (!canActOn(c.stage, who, supOf(c.employeeId))) continue;
    todo.push({
      key: `CR${c.id}`, kind: "Attendance correction", who: nameOf(c.employeeId),
      title: `${day(c.date)}: ${[c.checkIn && `in ${c.checkIn}`, c.checkOut && `out ${c.checkOut}`].filter(Boolean).join(", ")}`,
      detail: c.reason, when: c.submittedAt, link: "/hrm/attendance",
      approve: () => hr.decideCorrection(c.id, "approve", me), reject: (n) => hr.decideCorrection(c.id, "reject", me, n),
    });
  }
  if (can("hrm/employees", 2) && scope("hrm/employees") === "all") {
    for (const c of hr.profileChanges.filter((x) => x.stage === "pending_admin")) {
      todo.push({
        key: `PC${c.id}`, kind: "Profile change", who: nameOf(c.employeeId), title: `Change ${c.field} to ${c.newValue}`, when: c.submittedAt, link: "/hrm/employees",
        approve: () => { hr.decideProfileChange(c.id, "approve"); office?.notify({ to: c.employeeId, text: `Your ${c.field} was updated.`, href: "/hrm/employees", kind: "profile" }); },
        reject: () => { hr.decideProfileChange(c.id, "reject"); office?.notify({ to: c.employeeId, text: `Your request to change ${c.field} was not approved.`, href: "/hrm/employees", kind: "profile" }); },
      });
    }
  }
  if (isSA) {
    for (const c of hr.profileChanges.filter((x) => x.stage === "pending_sa" && x.field === "Salary Bank")) {
      const [bn, ac, ib, ct] = c.newValue.split("|").map((x) => x.trim());
      const old = hr.employee(c.employeeId);
      todo.push({
        key: `PC${c.id}`, kind: "Salary Bank", who: nameOf(c.employeeId), title: `${bn} · ${ac}`,
        detail: `IBAN ${ib}${ct ? ` · ${ct}` : ""}. Now: ${old?.bankName ?? ""} ${old?.accountNo ?? ""}`, when: c.submittedAt, link: `/hrm/employees/${c.employeeId}`,
        approve: () => { hr.decideProfileChange(c.id, "approve"); office?.notify({ to: c.employeeId, text: "Your new Salary Bank was approved.", href: "/hrm/employees", kind: "profile" }); },
        reject: () => { hr.decideProfileChange(c.id, "reject"); office?.notify({ to: c.employeeId, text: "Your Salary Bank request was not approved.", href: "/hrm/employees", kind: "profile" }); },
      });
    }
  }
  for (const e of ops.expenses) {
    if (e.stage === "approved" || e.stage === "rejected") continue;
    if (e.submittedById === me && !isSA) continue;
    if (!(isSA || (r.role === "admin" && r.canApprove && e.stage === "pending_admin"))) continue;
    todo.push({
      key: `EX${e.id}`, kind: "Expense", who: nameOf(e.submittedById), title: e.title, detail: [e.vendor, e.notes].filter(Boolean).join(" · "), amount: e.amount, when: e.createdAt, link: "/hrm/expenses",
      approve: () => ops.decideExpense(e.id, "approved", me), reject: (n) => ops.decideExpense(e.id, "rejected", me, n),
    });
  }
  for (const d of b.docs) {
    for (const which of ["cancel", "instalment"] as const) {
      const req = which === "cancel" ? d.cancelReq : d.instalmentReq;
      if (!req || !canActOn(req.stage, who, supOf(req.byId))) continue;
      todo.push({
        key: `BL${d.id}${which}`, kind: which === "cancel" ? "Invoice cancellation" : "Instalment request", who: nameOf(req.byId),
        title: `${d.number}${req.dates ? ` – ${req.dates.map((x) => day(x)).join(", ")}` : ""}`, detail: req.reason, when: req.at, link: `/crm/invoices/${d.id}`,
        approve: () => b.decide(d.id, which, "approved", me), reject: (n) => b.decide(d.id, which, "rejected", me, n),
      });
    }
  }
  if (isSA) {
    for (const p of ops.projects) {
      const c = p.closureReq;
      if (!c || c.stage !== "pending_sa") continue;
      todo.push({
        key: `PR${p.id}`, kind: "Project closure", who: nameOf(c.byId), title: `${p.name} – ${p.client}`, detail: c.note, when: c.at, link: `/hrm/projects/${p.id}`,
        approve: () => ops.decideProjectClosure(p.id, true, me), reject: (n) => ops.decideProjectClosure(p.id, false, me, n),
      });
    }
    for (const x of ops.inventory.filter((i) => i.status === "pending_sa")) {
      todo.push({
        key: `IN${x.id}`, kind: "Stock item", who: nameOf(x.addedById), title: `${x.name} – ${x.totalQty} ${x.unit}`, detail: x.note, amount: x.totalQty * x.unitCost, when: x.addedAt, link: "/hrm/inventory",
        approve: () => ops.decideInventoryItem(x.id, true, me), reject: () => ops.decideInventoryItem(x.id, false, me),
      });
    }
    for (const l of pay.letters.filter((x) => x.status === "pending_sa")) {
      todo.push({
        key: `LT${l.id}`, kind: `${l.type} letter`, who: nameOf(l.employeeId), title: l.subject, detail: "Open the letter to check it before approving.", amount: l.amount, when: l.createdAt, link: `/hrm/letters/${l.id}`,
        approve: () => pay.decideLetter(l.id, true, me), reject: (n) => pay.decideLetter(l.id, false, me, undefined, n),
      });
    }
  }
  todo.sort((a, c) => short(c.when).localeCompare(short(a.when)));

  const mine: Mine[] = [
    ...hr.leaves.filter((l) => l.employeeId === me).map((l) => ({ key: `LV${l.id}`, kind: l.type === "Short Leave" ? "Short leave" : "Leave", title: `${l.type === "Short Leave" ? l.hours : l.type} · ${day(l.from)}`, when: l.submittedAt, stage: l.stage, link: "/hrm/attendance" })),
    ...hr.corrections.filter((c) => c.employeeId === me).map((c) => ({ key: `CR${c.id}`, kind: "Attendance correction", title: day(c.date), when: c.submittedAt, stage: c.stage, link: "/hrm/attendance" })),
    ...hr.profileChanges.filter((c) => c.employeeId === me).map((c) => ({ key: `PC${c.id}`, kind: "Profile change", title: `${c.field} → ${c.newValue}`, when: c.submittedAt, stage: c.stage, link: "/hrm/employees" })),
    ...ops.expenses.filter((e) => e.submittedById === me).map((e) => ({ key: `EX${e.id}`, kind: "Expense", title: `${e.title} · ${pkr(e.amount)}`, when: e.createdAt, stage: e.stage, link: "/hrm/expenses" })),
    ...b.docs.flatMap((d) => (["cancel", "instalment"] as const).map((w) => ({ d, w, q: w === "cancel" ? d.cancelReq : d.instalmentReq })).filter((x) => x.q?.byId === me)
      .map((x) => ({ key: `BL${x.d.id}${x.w}`, kind: x.w === "cancel" ? "Invoice cancellation" : "Instalment request", title: x.d.number, when: x.q!.at, stage: x.q!.stage, link: `/crm/invoices/${x.d.id}` }))),
  ].sort((a, c) => short(c.when).localeCompare(short(a.when)));

  const badge = (st: string) => (st === "approved" || st === "rejected" || st.startsWith("pending_") ? <StageBadge stage={st as RequestStage} /> : <Badge color="gray">{st}</Badge>);
  const doReject = () => { if (rej) { rej.item.reject(rej.note.trim()); setRej(null); } };

  return (
    <>
      <PageHeader title={isSA ? "Approvals Hub" : r.role === "admin" ? "Approvals" : "My Requests"} subtitle="Everything waiting for a decision, in one place" />
      <div className="mb-3">
        <Pills<"todo" | "mine"> value={tab} onChange={setTab} items={[{ id: "todo", label: "Waiting for me", count: todo.length }, { id: "mine", label: "My requests", count: mine.length }]} />
      </div>
      {tab === "todo" ? (
        <Card bodyClass="p-0">
          {todo.length === 0 ? <Empty><CheckCheck className="mx-auto mb-1 text-slate-300" size={18} />Nothing is waiting for you</Empty> : (
            <ul className="divide-y divide-navy-50" data-testid="approval-list">
              {todo.map((it) => (
                <li key={it.key} className="flex flex-wrap items-start gap-3 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge color="brand">{it.kind}</Badge>
                      {it.amount ? <span className="tabular text-xs font-semibold text-slate-700">{pkr(it.amount)}</span> : null}
                    </div>
                    <Link href={it.link} className="mt-1 block text-[14px] font-bold text-navy-900 hover:underline">{it.title}</Link>
                    {it.detail && <div className="text-xs text-slate-600">{it.detail}</div>}
                    <div className="text-xs text-slate-500">{it.who}{it.when ? ` · ${fmtDate(short(it.when), { day: "numeric", month: "short" })}` : ""}</div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <Button size="sm" onClick={it.approve}><Check size={13} /> Approve</Button>
                    <Button size="sm" variant="secondary" onClick={() => setRej({ item: it, note: "" })}><X size={13} /> Reject</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : (
        <Card bodyClass="p-0">
          {mine.length === 0 ? <Empty>You have not sent any requests</Empty> : (
            <ul className="divide-y divide-navy-50" data-testid="my-requests">
              {mine.map((m) => (
                <li key={m.key} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-500">{m.kind} · {fmtDate(short(m.when), { day: "numeric", month: "short" })}</div>
                    <Link href={m.link} className="text-[13px] font-semibold text-navy-900 hover:underline">{m.title}</Link>
                  </div>
                  {badge(String(m.stage))}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      {rej && (
        <Modal title={`Reject ${rej.item.kind.toLowerCase()}`} onClose={() => setRej(null)} footer={<>
          <Button variant="secondary" onClick={() => setRej(null)}>Back</Button>
          <Button variant="danger" disabled={!rej.note.trim()} onClick={doReject}>Reject</Button>
        </>}>
          <p className="mb-2 text-[13px] text-slate-600">{rej.item.who}: {rej.item.title}</p>
          <Textarea value={rej.note} onChange={(e) => setRej({ ...rej, note: e.target.value })} placeholder="Write the reason. The person will see it." />
        </Modal>
      )}
    </>
  );
}
