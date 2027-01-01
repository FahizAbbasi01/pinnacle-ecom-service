"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Download, Lock, Plus, Receipt, Settings2, Wallet, X } from "lucide-react";
import { useOps } from "@/components/ops-store";
import { useRole } from "@/components/role-context";
import { DeleteButton } from "@/components/delete-button";
import { useActor, PersonSelect, Pills, SearchInput, downloadCsv } from "@/components/crm/common";
import { AttachPicker, AttachmentList } from "@/components/requests/common";
import { ApprovalTrail, StageBadge } from "@/components/hr/common";
import { useQueryAction } from "@/components/quick-actions";
import { Button, Field, Input, Loading, Modal, Select, Textarea } from "@/components/forms";
import { Badge, BarList, Card, Empty, PageHeader, Progress, Stat } from "@/components/ui";
import { EXPENSE_CATEGORIES, type ExpenseCategory, type ExpenseItem, type ExpenseKind } from "@/lib/ops-types";
import type { Attachment } from "@/lib/request-types";
import { fmtDate } from "@/lib/dates";
import { pkr, pkrShort } from "@/lib/format";

type View = "all" | "approvals" | "approved" | "pending" | "budget";

export default function ExpensesPage() {
  const ops = useOps();
  const r = useRole();
  const { me, isSA, isAdmin, canApprove, nameOf, employees, can, scope, inScope } = useActor();
  const [view, setView] = useState<View | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [kind, setKind] = useState("");
  const [who, setWho] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [d, setD] = useState<{ title: string; category: ExpenseCategory; kind: ExpenseKind; amount: number; date: string; vendor: string; notes: string; receipt: Attachment[] }>({
    title: "", category: "Office Supplies", kind: "claim", amount: 0, date: "", vendor: "", notes: "", receipt: [],
  });
  const [reject, setReject] = useState<{ exp: ExpenseItem; note: string } | null>(null);
  const [limitEdit, setLimitEdit] = useState<{ monthlyLimit: number; saThreshold: number } | null>(null);

  const canAdd = can("hrm/expenses", 2);
  const isFull = can("hrm/expenses", 3);
  const sc = scope("hrm/expenses");
  const own = sc === "own";

  const openNew = () => {
    if (!ops || !canAdd) return;
    setTried(false);
    setD({
      title: "", category: own ? "Travel & Fuel" : "Office Supplies",
      kind: own ? "claim" : "office", amount: 0, date: ops.today, vendor: "", notes: "", receipt: [],
    });
    setAddOpen(true);
  };
  useQueryAction("new", openNew);

  const canDecide = (e: ExpenseItem) => {
    if (e.stage === "approved" || e.stage === "rejected") return false;
    if (e.submittedById === me && !isSA) return false;
    if (isSA) return true;
    return isAdmin && canApprove && e.stage === "pending_admin";
  };

  const base = useMemo(() => {
    if (!ops) return [];
    return ops.expenses.filter((e) => inScope("hrm/expenses", [e.submittedById]) || canDecide(e));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ops, me, sc, isSA, isAdmin, canApprove]);

  if (!ops) return <Loading />;
  if (!can("hrm/expenses")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to Expenses.</div></Card>;

  const month = ops.today.slice(0, 7);
  const toApprove = base.filter(canDecide);
  const v: View = view ?? (toApprove.length ? "approvals" : "all");
  const pending = base.filter((e) => e.stage !== "approved" && e.stage !== "rejected");
  const approved = base.filter((e) => e.stage === "approved");
  const monthApproved = approved.filter((e) => e.date.startsWith(month));
  const monthSpent = monthApproved.reduce((s, e) => s + e.amount, 0);
  const limit = ops.expenseSettings.monthlyLimit;
  const pct = limit ? Math.round((monthSpent / limit) * 100) : 0;
  const unpaidCount = approved.filter((e) => !e.paid).length;
  const unpaidTotal = approved.filter((e) => !e.paid).reduce((s, e) => s + e.amount, 0);

  const s = q.trim().toLowerCase();
  const src = v === "approvals" ? toApprove : v === "approved" ? approved : v === "pending" ? pending : base;
  const rows = src
    .filter((e) =>
      (!cat || e.category === cat) &&
      (!kind || e.kind === kind) &&
      (!who || e.submittedById === who) &&
      (!s || [e.id, e.title, e.vendor, e.category, nameOf(e.submittedById)].some((x) => x.toLowerCase().includes(s))),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  const byCategory = EXPENSE_CATEGORIES.map((c) => ({
    label: c,
    value: monthApproved.filter((e) => e.category === c).reduce((sum, e) => sum + e.amount, 0),
  })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);

  const people = Array.from(new Set(base.map((e) => e.submittedById))).map((id) => ({ id, name: nameOf(id) }));

  const errs = {
    title: !d.title.trim() ? "Write what the expense is for" : "",
    amount: !(d.amount > 0) ? "Enter an amount above 0" : "",
    date: !d.date ? "Choose a date" : "",
  };

  const saveNew = () => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    ops.addExpense({
      date: d.date,
      title: d.title.trim(),
      category: d.category,
      kind: d.kind,
      amount: d.amount,
      vendor: d.vendor.trim(),
      notes: d.notes.trim(),
      receipt: d.receipt.length ? d.receipt : undefined,
      submittedById: me,
    }, r.role);
    setAddOpen(false);
  };

  return (
    <>
      <PageHeader
        title={own ? "My Expense Claims" : "Expenses & Budget"}
        subtitle={own ? "Submit reimbursement claims with receipts and track approval & payment" : "Daily office expenses, staff reimbursement claims, category totals and monthly budget"}
        right={
          <div className="flex flex-wrap gap-2">
            {isSA && (
              <Button variant="secondary" onClick={() => setLimitEdit({ monthlyLimit: ops.expenseSettings.monthlyLimit, saThreshold: ops.expenseSettings.saThreshold })}>
                <Settings2 size={14} /> Budget limit
              </Button>
            )}
            {isFull && (
              <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => downloadCsv(
                `expenses-${ops.today}.csv`,
                ["ID", "Date", "Title", "Category", "Type", "Vendor", "Amount", "Submitted by", "Stage", "Paid"],
                rows.map((e) => [e.id, e.date, e.title, e.category, e.kind === "office" ? "Office expense" : "Reimbursement claim", e.vendor, e.amount, nameOf(e.submittedById), e.stage, e.paid ? "Yes" : "No"]),
              )}><Download size={14} /> Export</Button>
            )}
            {canAdd && <Button onClick={openNew}><Plus size={15} /> {own ? "Submit claim" : "Add expense"}</Button>}
          </div>
        }
      />

      {!own && pct >= 90 && (
        <div className={`mb-4 flex items-center gap-3 rounded-2xl border px-4 py-3 text-[13px] ${pct >= 100 ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
          <AlertTriangle size={16} className="shrink-0" />
          <span><b>{pct >= 100 ? "Monthly expense limit exceeded:" : "Approaching monthly expense limit:"}</b> {pkr(monthSpent)} spent of {pkr(limit)} ({pct}%).</span>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={own ? "Approved this month" : "Spent this month"} color="rose" value={pkrShort(monthSpent)} icon={Receipt} hint={own ? `${monthApproved.length} claims` : `${pct}% of ${pkrShort(limit)} limit`} tone={!own && pct >= 100 ? "bad" : "default"} />
        <Stat label="Pending approval" value={String(pending.length)} icon={AlertTriangle} tone={pending.length ? "warn" : "good"} hint={pkrShort(pending.reduce((s2, e) => s2 + e.amount, 0))} />
        <Stat label="Waiting for payment" color="amber" value={pkrShort(unpaidTotal)} icon={Wallet} hint={`${unpaidCount} approved unpaid`} />
        <Stat label={own ? "Paid / reimbursed" : "Monthly limit"} value={own ? pkrShort(approved.filter((e) => e.paid).reduce((s2, e) => s2 + e.amount, 0)) : pkrShort(limit)} icon={CheckCircle2} tone="good" hint={own ? "Cleared" : `SA approval > ${pkrShort(ops.expenseSettings.saThreshold)}`} />
      </div>

      <div className="mb-3">
        <Pills<View> value={view ?? v} onChange={setView} items={[
          ...(toApprove.length || v === "approvals" ? [{ id: "approvals" as View, label: "Waiting for my approval", count: toApprove.length }] : []),
          { id: "all", label: "All", count: base.length },
          { id: "pending", label: "Pending", count: pending.length },
          { id: "approved", label: "Approved", count: approved.length },
          ...(!own ? [{ id: "budget" as View, label: "By category & budget" }] : []),
        ]} />
      </div>

      {v === "budget" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="This month vs budget">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-sm font-semibold text-navy-900">Monthly office spending</span>
              <span className="tabular text-lg font-bold text-navy-900">{pkr(monthSpent)} <span className="text-xs font-normal text-slate-400">/ {pkr(limit)}</span></span>
            </div>
            <Progress value={pct} tone={pct >= 100 ? "red" : pct >= 80 ? "amber" : "brand"} />
            <div className="mt-4 text-xs text-slate-500">
              Expenses above <b>{pkr(ops.expenseSettings.saThreshold)}</b> automatically require Super Admin approval after Admin.
            </div>
          </Card>
          <Card title="Spending by category (this month)">
            {byCategory.length === 0 ? <Empty>No approved expenses this month</Empty> : (
              <BarList rows={byCategory} format={pkr} />
            )}
          </Card>
        </div>
      ) : (
        <Card bodyClass="p-0">
          <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
            <SearchInput value={q} onChange={setQ} placeholder="Search title, vendor, category, person" />
            <Select value={cat} onChange={(e) => setCat(e.target.value)} options={[{ value: "", label: "All categories" }, ...EXPENSE_CATEGORIES]} className="!w-auto flex-1 sm:!w-44 sm:flex-none" />
            <Select value={kind} onChange={(e) => setKind(e.target.value)} options={[{ value: "", label: "All types" }, { value: "office", label: "Office expense" }, { value: "claim", label: "Reimbursement claim" }]} className="!w-auto flex-1 sm:!w-44 sm:flex-none" />
            {people.length > 1 && <PersonSelect value={who} onChange={setWho} people={people} allLabel="Everyone" className="!w-auto flex-1 sm:!w-44 sm:flex-none" />}
          </div>

          {rows.length === 0 ? <Empty>No expenses here</Empty> : (
            <ul className="divide-y divide-navy-50">
              {rows.map((e) => {
                const decide = canDecide(e);
                return (
                  <li key={e.id} className={`px-4 py-3.5 sm:px-5 ${decide ? "bg-amber-50/40" : ""}`}>
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-400">{e.id}</span>
                          <Badge color="navy">{e.category}</Badge>
                          <Badge color={e.kind === "office" ? "brand" : "blue"}>{e.kind === "office" ? "Office" : "Claim"}</Badge>
                          <StageBadge stage={e.stage} />
                          {e.stage === "approved" && (
                            <Badge color={e.paid ? "green" : "amber"}>{e.paid ? "Paid" : "Unpaid"}</Badge>
                          )}
                        </div>
                        <div className="mt-1 text-[14px] font-bold text-navy-900">{e.title}</div>
                        <div className="text-xs text-slate-500">
                          {fmtDate(e.date)} · by <b className="text-navy-800">{nameOf(e.submittedById)}</b>
                          {e.vendor ? ` · ${e.vendor}` : ""}
                          {e.notes ? ` · ${e.notes}` : ""}
                        </div>
                        <div className="mt-1.5">
                          <ApprovalTrail path={e.path} trail={e.trail} stage={e.stage} nameOf={nameOf} />
                        </div>
                        <AttachmentList files={e.receipt} />
                      </div>

                      <div className="text-right">
                        <div className="tabular text-base font-extrabold text-navy-900">{pkr(e.amount)}</div>
                        <div className="mt-2 flex flex-wrap justify-end gap-1.5 print:hidden">
                          {decide && (
                            <>
                              <Button size="sm" onClick={() => ops.decideExpense(e.id, "approved", me)}><Check size={13} /> Approve</Button>
                              <Button size="sm" variant="secondary" onClick={() => setReject({ exp: e, note: "" })}><X size={13} /> Reject</Button>
                            </>
                          )}
                          {e.stage === "approved" && !e.paid && isFull && (
                            <Button size="sm" variant="secondary" onClick={() => ops.markExpensePaid(e.id, me)}><Wallet size={13} /> Mark paid</Button>
                          )}
                          <DeleteButton what={`Expense ${e.id} – ${e.title}`} onConfirm={() => ops.deleteExpense(e.id, me)} />
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {addOpen && (
        <Modal wide title={own ? "Submit reimbursement claim" : "Add office expense / claim"} onClose={() => setAddOpen(false)} footer={<>
          <Button variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
          <Button onClick={saveNew}>Submit</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title / description *" error={tried ? errs.title : ""} className="sm:col-span-2">
              <Input value={d.title} placeholder="e.g. Client visit fuel / Office internet bill" onChange={(e) => setD({ ...d, title: e.target.value })} />
            </Field>
            <Field label="Category">
              <Select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as ExpenseCategory })} options={[...EXPENSE_CATEGORIES]} />
            </Field>
            <Field label="Type">
              <Select disabled={own} value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as ExpenseKind })}
                options={[{ value: "claim", label: "Employee reimbursement claim" }, { value: "office", label: "Direct office expense" }]} />
            </Field>
            <Field label="Amount (Rs) *" error={tried ? errs.amount : ""}>
              <Input type="number" min={1} value={d.amount || ""} onChange={(e) => setD({ ...d, amount: Number(e.target.value) })} />
            </Field>
            <Field label="Date *" error={tried ? errs.date : ""}>
              <Input type="date" max={ops.today} value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
            </Field>
            <Field label="Vendor / paid to" className="sm:col-span-2">
              <Input value={d.vendor} placeholder="e.g. LESCO / PSO / Hall Road" onChange={(e) => setD({ ...d, vendor: e.target.value })} />
            </Field>
            <Field label="Notes" className="sm:col-span-2">
              <Textarea rows={2} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <div className="mb-1 text-xs font-semibold text-navy-700/80">Receipt / bill photo</div>
              <AttachPicker files={d.receipt} onChange={(f) => setD({ ...d, receipt: f })} />
            </div>
          </div>
          {!isSA && (
            <p className="mt-3 text-xs text-slate-500">
              {d.amount > ops.expenseSettings.saThreshold
                ? `Above ${pkr(ops.expenseSettings.saThreshold)} – requires Super Admin approval.`
                : "Sent for approval."}
            </p>
          )}
        </Modal>
      )}

      {reject && (
        <Modal title="Reject expense" onClose={() => setReject(null)} footer={<>
          <Button variant="secondary" onClick={() => setReject(null)}>Back</Button>
          <Button variant="danger" disabled={!reject.note.trim()} onClick={() => { ops.decideExpense(reject.exp.id, "rejected", me, reject.note.trim()); setReject(null); }}>Reject</Button>
        </>}>
          <Field label="Reason for rejection *">
            <Textarea rows={3} value={reject.note} onChange={(e) => setReject({ ...reject, note: e.target.value })} />
          </Field>
        </Modal>
      )}

      {limitEdit && (
        <Modal title="Monthly expense budget & approval threshold" onClose={() => setLimitEdit(null)} footer={<>
          <Button variant="secondary" onClick={() => setLimitEdit(null)}>Cancel</Button>
          <Button disabled={!(limitEdit.monthlyLimit > 0)} onClick={() => {
            ops.saveExpenseSettings({ ...ops.expenseSettings, monthlyLimit: limitEdit.monthlyLimit, saThreshold: Math.max(0, limitEdit.saThreshold) });
            setLimitEdit(null);
          }}>Save limits</Button>
        </>}>
          <div className="space-y-3">
            <Field label="Monthly expense budget (Rs)" hint="Shown on Super Admin dashboard and category alerts">
              <Input type="number" min={1000} step={5000} value={limitEdit.monthlyLimit} onChange={(e) => setLimitEdit({ ...limitEdit, monthlyLimit: Number(e.target.value) })} />
            </Field>
            <Field label="Require Super Admin approval above (Rs)" hint="Expenses up to this amount can be approved by Admin alone">
              <Input type="number" min={0} step={1000} value={limitEdit.saThreshold} onChange={(e) => setLimitEdit({ ...limitEdit, saThreshold: Number(e.target.value) })} />
            </Field>
          </div>
        </Modal>
      )}
    </>
  );
}
