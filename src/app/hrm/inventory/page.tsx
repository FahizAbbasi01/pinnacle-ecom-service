"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Boxes, Check, Download, Lock, PackageCheck, PackagePlus, Plus, RotateCcw, Send, X } from "lucide-react";
import { useOps } from "@/components/ops-store";
import { DeleteButton } from "@/components/delete-button";
import { useActor, PersonSelect, SearchInput, downloadCsv } from "@/components/crm/common";
import { useQueryAction } from "@/components/quick-actions";
import { Button, Field, Input, Loading, Modal, Select, Tabs, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { INVENTORY_CATEGORIES, type InventoryCategory, type InventoryIssue, type InventoryItem } from "@/lib/ops-types";
import { fmtDt } from "@/lib/dates";
import { pkr, pkrShort } from "@/lib/format";

type Tab = "stock" | "issued" | "audit";

export default function InventoryPage() {
  const ops = useOps();
  const { me, isSA, nameOf, employees, can, scope } = useActor();
  const [tab, setTab] = useState<Tab>("stock");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [showReturned, setShowReturned] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [tried, setTried] = useState(false);
  const [d, setD] = useState({
    name: "", category: "Laptops & IT" as InventoryCategory, sku: "", unit: "pcs",
    totalQty: 1, minStock: 1, unitCost: 0, location: "Main Office", note: "",
  });

  const [restock, setRestock] = useState<{ item: InventoryItem; qty: number; note: string } | null>(null);
  const [issueModal, setIssueModal] = useState<{ itemId: string; employeeId: string; qty: number; serialTag: string; condition: "New" | "Good" | "Fair"; note: string; tried: boolean } | null>(null);
  const [retModal, setRetModal] = useState<{ issue: InventoryIssue; condition: "Good" | "Fair" | "Damaged" } | null>(null);

  const canManage = can("hrm/inventory", 2);
  const isFull = can("hrm/inventory", 3);
  const own = scope("hrm/inventory") === "own";

  useQueryAction("new", () => {
    if (canManage) { setTried(false); setAddOpen(true); }
  });

  const myIssues = useMemo(() => {
    if (!ops) return [];
    return ops.issues.filter((x) => !own || x.employeeId === me);
  }, [ops, own, me]);

  if (!ops) return <Loading />;
  if (!can("hrm/inventory")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to Inventory.</div></Card>;

  // Employee self-service view ("My Issued Items")
  if (own && !canManage) {
    const active = myIssues.filter((x) => !x.returnedAt);
    const returned = myIssues.filter((x) => !!x.returnedAt);
    return (
      <>
        <PageHeader title="My Issued Items" subtitle="Company laptops, phones and equipment currently issued in your name" />
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Stat label="Held by me" color="orange" value={String(active.reduce((s, x) => s + x.qty, 0))} icon={Boxes} hint={`${active.length} item${active.length === 1 ? "" : "s"}`} />
          <Stat label="Returned previously" value={String(returned.length)} icon={PackageCheck} tone="good" />
        </div>
        <Card title="Assets in your name" bodyClass="p-0">
          {myIssues.length === 0 ? <Empty>No assets issued to you</Empty> : (
            <ul className="divide-y divide-navy-50">
              {myIssues.map((iss) => {
                const item = ops.inventory.find((x) => x.id === iss.itemId);
                return (
                  <li key={iss.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <span className="grid h-9 w-9 place-items-center rounded-xl bg-orange-100 text-orange-700"><Boxes size={16} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-bold text-navy-900">{item?.name ?? iss.itemId}</span>
                        <Badge color={iss.returnedAt ? "gray" : "green"}>{iss.returnedAt ? "Returned" : "Active"}</Badge>
                        {iss.serialTag && <Badge color="navy">{iss.serialTag}</Badge>}
                      </div>
                      <div className="text-xs text-slate-500">
                        Qty: {iss.qty} {item?.unit ?? "pcs"} · Condition: {iss.condition} · Issued {fmtDt(iss.issuedAt, ops.today)} by {nameOf(iss.issuedById)}
                        {iss.note ? ` · ${iss.note}` : ""}
                      </div>
                      {iss.returnedAt && <div className="text-xs text-slate-400">Returned {fmtDt(iss.returnedAt, ops.today)} ({iss.returnCondition})</div>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </>
    );
  }

  const s = q.trim().toLowerCase();
  const stockRows = ops.inventory.filter((x) =>
    (!cat || x.category === cat) &&
    (!s || [x.id, x.name, x.sku, x.category, x.location].some((v) => v.toLowerCase().includes(s))),
  );
  const issuedRows = myIssues.filter((iss) => {
    const item = ops.inventory.find((x) => x.id === iss.itemId);
    return (showReturned || !iss.returnedAt) &&
      (!s || [iss.id, iss.serialTag, item?.name ?? "", nameOf(iss.employeeId)].some((v) => v.toLowerCase().includes(s)));
  });

  const approvedItems = ops.inventory.filter((x) => x.status === "approved");
  const pendingApproval = ops.inventory.filter((x) => x.status === "pending_sa");
  const lowStock = approvedItems.filter((x) => ops.availableQty(x.id) <= x.minStock);
  const totalValue = approvedItems.reduce((sum, x) => sum + x.totalQty * x.unitCost, 0);
  const activeIssuesCount = ops.issues.filter((x) => !x.returnedAt).reduce((sum, x) => sum + x.qty, 0);
  const people = employees.map((e) => ({ id: e.id, name: `${e.name} – ${e.department}` }));

  const errs = {
    name: !d.name.trim() ? "Item name is required" : "",
    totalQty: !(d.totalQty > 0) ? "Quantity must be at least 1" : "",
    unitCost: d.unitCost < 0 ? "Cannot be negative" : "",
  };

  const saveNewItem = () => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    ops.addInventoryItem({
      name: d.name.trim(),
      category: d.category,
      sku: d.sku.trim() || `SKU-${Date.now().toString(36).slice(-4).toUpperCase()}`,
      unit: d.unit.trim() || "pcs",
      totalQty: d.totalQty,
      minStock: Math.max(0, d.minStock),
      unitCost: Math.max(0, d.unitCost),
      location: d.location.trim() || "Main Office",
      addedById: me,
      note: d.note.trim() || undefined,
    }, isSA);
    setAddOpen(false);
  };

  return (
    <>
      <PageHeader
        title="Inventory & Assets"
        subtitle="Track office stock, issue equipment to staff, record returns and audit stock entries"
        right={
          <div className="flex flex-wrap gap-2">
            {isFull && (
              <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => downloadCsv(
                `inventory-audit-${ops.today}.csv`,
                ["ID", "Item", "Category", "SKU", "Total", "Available", "Issued", "Unit Cost", "Total Value", "Location", "Status"],
                ops.inventory.map((x) => {
                  const avail = ops.availableQty(x.id);
                  return [x.id, x.name, x.category, x.sku, x.totalQty, avail, x.totalQty - avail, x.unitCost, x.totalQty * x.unitCost, x.location, x.status];
                }),
              )}><Download size={14} /> Audit export</Button>
            )}
            {canManage && (
              <>
                <Button variant="secondary" onClick={() => setIssueModal({ itemId: approvedItems.find((x) => ops.availableQty(x.id) > 0)?.id ?? "", employeeId: "", qty: 1, serialTag: "", condition: "Good", note: "", tried: false })}>
                  <Send size={14} /> Issue asset
                </Button>
                <Button onClick={() => { setTried(false); setAddOpen(true); }}><Plus size={15} /> Add stock</Button>
              </>
            )}
          </div>
        }
      />

      {pendingApproval.length > 0 && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          <div className="font-bold">Pending stock approval ({pendingApproval.length})</div>
          <ul className="mt-2 space-y-2">
            {pendingApproval.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white/80 px-3 py-2 ring-1 ring-amber-200">
                <div className="min-w-0 flex-1">
                  <b>{x.name}</b> · {x.totalQty} {x.unit} ({pkr(x.unitCost)} each) · added by {nameOf(x.addedById)}
                  {x.note && <div className="text-xs text-slate-600">{x.note}</div>}
                </div>
                {isSA && (
                  <div className="flex gap-1.5">
                    <Button size="sm" onClick={() => ops.decideInventoryItem(x.id, true, me)}><Check size={13} /> Approve</Button>
                    <Button size="sm" variant="secondary" onClick={() => ops.decideInventoryItem(x.id, false, me)}><X size={13} /> Reject</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Stock items" color="orange" value={String(approvedItems.length)} icon={Boxes} hint={`${approvedItems.reduce((s2, x) => s2 + x.totalQty, 0)} total units`} />
        <Stat label="Issued to staff" color="indigo" value={String(activeIssuesCount)} icon={PackageCheck} hint={`${ops.issues.filter((x) => !x.returnedAt).length} active assignments`} />
        <Stat label="Low stock alerts" value={String(lowStock.length)} icon={AlertTriangle} tone={lowStock.length ? "bad" : "good"} hint={lowStock.length ? lowStock.map((x) => x.name.split(" ")[0]).join(", ") : "Stock healthy"} />
        <Stat label="Asset value" value={pkrShort(totalValue)} icon={PackagePlus} tone="good" hint="Approved stock" />
      </div>

      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { id: "stock", label: "Assets & Stock", count: stockRows.length },
        { id: "issued", label: "Issued Items", count: ops.issues.filter((x) => !x.returnedAt).length },
        { id: "audit", label: "Stock Movements", count: ops.inventoryLogs.length },
      ]} />

      {tab === "stock" && (
        <Card bodyClass="p-0">
          <div className="flex flex-wrap gap-2 border-b border-navy-50 p-3 print:hidden">
            <SearchInput value={q} onChange={setQ} placeholder="Search item, SKU, location" />
            <Select value={cat} onChange={(e) => setCat(e.target.value)} options={[{ value: "", label: "All categories" }, ...INVENTORY_CATEGORIES]} className="!w-auto flex-1 sm:!w-48 sm:flex-none" />
          </div>
          {stockRows.length === 0 ? <Empty>No stock items found</Empty> : (
            <ul className="divide-y divide-navy-50">
              {stockRows.map((x) => {
                const avail = ops.availableQty(x.id);
                const issued = x.totalQty - avail;
                const low = x.status === "approved" && avail <= x.minStock;
                return (
                  <li key={x.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5 ${low ? "bg-amber-50/40" : ""}`}>
                    <div className="min-w-0 flex-1 basis-56">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-400">{x.id}</span>
                        <Badge color="navy">{x.category}</Badge>
                        {x.status === "pending_sa" && <Badge color="amber">Pending approval</Badge>}
                        {x.status === "rejected" && <Badge color="red">Rejected</Badge>}
                        {low && <Badge color="red">Low stock</Badge>}
                      </div>
                      <div className="mt-0.5 text-[14px] font-bold text-navy-900">{x.name}</div>
                      <div className="text-xs text-slate-500">SKU {x.sku} · {x.location} · {pkr(x.unitCost)}/{x.unit}</div>
                    </div>
                    <div className="flex items-center gap-4 text-right">
                      <div>
                        <div className="tabular text-sm font-bold text-navy-900">{avail} <span className="text-xs font-normal text-slate-400">/ {x.totalQty} {x.unit}</span></div>
                        <div className="text-[11px] text-slate-500">{issued} issued · avail</div>
                      </div>
                      {canManage && x.status === "approved" && (
                        <div className="flex gap-1.5 print:hidden">
                          <Button size="sm" variant="secondary" onClick={() => setRestock({ item: x, qty: 1, note: "" })}>+ Stock</Button>
                          <Button size="sm" disabled={avail === 0} onClick={() => setIssueModal({ itemId: x.id, employeeId: "", qty: 1, serialTag: "", condition: "Good", note: "", tried: false })}>Issue</Button>
                          <DeleteButton what={`Inventory item ${x.id} – ${x.name}`} onConfirm={() => ops.deleteInventoryItem(x.id, me)} />
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {tab === "issued" && (
        <Card bodyClass="p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-navy-50 p-3 print:hidden">
            <SearchInput value={q} onChange={setQ} placeholder="Search employee, item, serial tag" />
            <Button variant={showReturned ? "navy" : "secondary"} onClick={() => setShowReturned(!showReturned)}>
              {showReturned ? "Showing returned too" : "Show returned"}
            </Button>
          </div>
          {issuedRows.length === 0 ? <Empty>No issued items</Empty> : (
            <ul className="divide-y divide-navy-50">
              {issuedRows.map((iss) => {
                const item = ops.inventory.find((x) => x.id === iss.itemId);
                return (
                  <li key={iss.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-bold text-navy-900">{item?.name ?? iss.itemId}</span>
                        <Badge color="navy">{iss.qty} {item?.unit ?? "pcs"}</Badge>
                        {iss.serialTag && <Badge color="brand">{iss.serialTag}</Badge>}
                        <Badge color={iss.returnedAt ? "gray" : "green"}>{iss.returnedAt ? "Returned" : "With employee"}</Badge>
                      </div>
                      <div className="text-xs text-slate-500">
                        Holder: <b className="text-navy-900">{nameOf(iss.employeeId)}</b> · Issued {fmtDt(iss.issuedAt, ops.today)} by {nameOf(iss.issuedById)}
                        {iss.note ? ` · ${iss.note}` : ""}
                      </div>
                      {iss.returnedAt && <div className="text-xs text-slate-400">Returned {fmtDt(iss.returnedAt, ops.today)} ({iss.returnCondition}) · checked by {nameOf(iss.returnedById ?? "")}</div>}
                    </div>
                    {canManage && !iss.returnedAt && (
                      <Button size="sm" variant="secondary" className="print:hidden" onClick={() => setRetModal({ issue: iss, condition: "Good" })}>
                        <RotateCcw size={13} /> Return
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      {tab === "audit" && (
        <Card title="Stock movement & audit log" bodyClass="p-0">
          {ops.inventoryLogs.length === 0 ? <Empty>No movements logged yet</Empty> : (
            <ul className="divide-y divide-navy-50">
              {ops.inventoryLogs.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13px] sm:px-5">
                  <div>
                    <Badge color={l.kind === "return" || l.kind === "approved" ? "green" : l.kind === "rejected" ? "red" : l.kind === "issue" ? "amber" : "brand"}>{l.kind.replace("_", " ")}</Badge>{" "}
                    <span className="text-navy-900">{l.text}</span>
                  </div>
                  <span className="text-xs text-slate-500">{nameOf(l.byId)} · {fmtDt(l.at, ops.today)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {addOpen && (
        <Modal wide title="Add new inventory item" onClose={() => setAddOpen(false)} footer={<>
          <Button variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
          <Button onClick={saveNewItem}>{isSA ? "Add to stock" : "Submit for approval"}</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Item name *" error={tried ? errs.name : ""} className="sm:col-span-2"><Input value={d.name} placeholder="e.g. MacBook Air M2 / Office Printer" onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
            <Field label="Category"><Select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as InventoryCategory })} options={[...INVENTORY_CATEGORIES]} /></Field>
            <Field label="SKU / code"><Input value={d.sku} placeholder="e.g. IT-LAP-09" onChange={(e) => setD({ ...d, sku: e.target.value })} /></Field>
            <Field label="Quantity *" error={tried ? errs.totalQty : ""}><Input type="number" min={1} value={d.totalQty || ""} onChange={(e) => setD({ ...d, totalQty: Number(e.target.value) })} /></Field>
            <Field label="Unit"><Input value={d.unit} placeholder="pcs / boxes / sets" onChange={(e) => setD({ ...d, unit: e.target.value })} /></Field>
            <Field label="Unit cost (Rs)" error={tried ? errs.unitCost : ""}><Input type="number" min={0} value={d.unitCost || ""} onChange={(e) => setD({ ...d, unitCost: Number(e.target.value) })} /></Field>
            <Field label="Low stock alert at"><Input type="number" min={0} value={d.minStock} onChange={(e) => setD({ ...d, minStock: Number(e.target.value) })} /></Field>
            <Field label="Location" className="sm:col-span-2"><Input value={d.location} onChange={(e) => setD({ ...d, location: e.target.value })} /></Field>
            <Field label="Note" className="sm:col-span-2"><Textarea rows={2} value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} /></Field>
          </div>
          {!isSA && <p className="mt-3 text-xs text-slate-500">New stock entries are sent to the Super Admin for approval before issuance.</p>}
        </Modal>
      )}

      {restock && (
        <Modal title={`Add stock – ${restock.item.name}`} onClose={() => setRestock(null)} footer={<>
          <Button variant="secondary" onClick={() => setRestock(null)}>Cancel</Button>
          <Button disabled={!(restock.qty > 0)} onClick={() => { ops.addStock(restock.item.id, restock.qty, me, restock.note.trim()); setRestock(null); }}>Add +{restock.qty}</Button>
        </>}>
          <div className="space-y-3">
            <Field label={`Quantity to add (${restock.item.unit})`}><Input type="number" min={1} value={restock.qty || ""} onChange={(e) => setRestock({ ...restock, qty: Number(e.target.value) })} /></Field>
            <Field label="Purchase / invoice note"><Input value={restock.note} placeholder="e.g. Purchased 2 more from Hall Road" onChange={(e) => setRestock({ ...restock, note: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {issueModal && (
        <Modal title="Issue asset / stock to employee" onClose={() => setIssueModal(null)} footer={<>
          <Button variant="secondary" onClick={() => setIssueModal(null)}>Cancel</Button>
          <Button onClick={() => {
            const avail = ops.availableQty(issueModal.itemId);
            if (!issueModal.itemId || !issueModal.employeeId || issueModal.qty < 1 || issueModal.qty > avail) {
              setIssueModal({ ...issueModal, tried: true });
              return;
            }
            ops.issueItem({
              itemId: issueModal.itemId, employeeId: issueModal.employeeId, qty: issueModal.qty,
              serialTag: issueModal.serialTag.trim(), condition: issueModal.condition, issuedById: me, note: issueModal.note.trim() || undefined,
            });
            setIssueModal(null);
          }}>Issue item</Button>
        </>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Item *" className="sm:col-span-2" error={issueModal.tried && !issueModal.itemId ? "Pick an item" : ""}>
              <Select value={issueModal.itemId} onChange={(e) => setIssueModal({ ...issueModal, itemId: e.target.value })}
                options={[{ value: "", label: "Choose item…" }, ...approvedItems.filter((x) => ops.availableQty(x.id) > 0).map((x) => ({ value: x.id, label: `${x.name} (${ops.availableQty(x.id)} ${x.unit} avail)` }))]} />
            </Field>
            <Field label="Issue to employee *" className="sm:col-span-2" error={issueModal.tried && !issueModal.employeeId ? "Choose employee" : ""}>
              <PersonSelect value={issueModal.employeeId} onChange={(v) => setIssueModal({ ...issueModal, employeeId: v })} people={people} allLabel="Choose employee…" />
            </Field>
            <Field label="Quantity *" error={issueModal.tried && (issueModal.qty < 1 || issueModal.qty > ops.availableQty(issueModal.itemId)) ? `Available: ${ops.availableQty(issueModal.itemId)}` : ""}>
              <Input type="number" min={1} value={issueModal.qty || ""} onChange={(e) => setIssueModal({ ...issueModal, qty: Number(e.target.value) })} />
            </Field>
            <Field label="Condition">
              <Select value={issueModal.condition} onChange={(e) => setIssueModal({ ...issueModal, condition: e.target.value as "New" | "Good" | "Fair" })} options={["New", "Good", "Fair"]} />
            </Field>
            <Field label="Asset tag / serial #" className="sm:col-span-2"><Input value={issueModal.serialTag} placeholder="e.g. DL-5420-014" onChange={(e) => setIssueModal({ ...issueModal, serialTag: e.target.value })} /></Field>
            <Field label="Note" className="sm:col-span-2"><Input value={issueModal.note} placeholder="e.g. Issued for remote support" onChange={(e) => setIssueModal({ ...issueModal, note: e.target.value })} /></Field>
          </div>
        </Modal>
      )}

      {retModal && (
        <Modal title="Record asset return" onClose={() => setRetModal(null)} footer={<>
          <Button variant="secondary" onClick={() => setRetModal(null)}>Cancel</Button>
          <Button onClick={() => { ops.returnItem(retModal.issue.id, me, retModal.condition); setRetModal(null); }}>Confirm return</Button>
        </>}>
          <p className="mb-3 text-[13px] text-slate-600">
            Returning <b>{retModal.issue.qty}</b> × <b>{ops.inventory.find((x) => x.id === retModal.issue.itemId)?.name}</b> from <b>{nameOf(retModal.issue.employeeId)}</b>.
          </p>
          <Field label="Return condition">
            <Select value={retModal.condition} onChange={(e) => setRetModal({ ...retModal, condition: e.target.value as "Good" | "Fair" | "Damaged" })} options={["Good", "Fair", "Damaged"]} />
          </Field>
        </Modal>
      )}
    </>
  );
}
