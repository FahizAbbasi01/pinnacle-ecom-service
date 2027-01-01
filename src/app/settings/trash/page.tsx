"use client";

import { useState } from "react";
import { Lock, RotateCcw, Trash2 } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useActor } from "@/components/crm/common";
import { useCRM } from "@/components/crm-store";
import { useOps } from "@/components/ops-store";
import { useHR } from "@/components/hr-store";
import { Button, Loading, Modal } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { daysLeft, type TrashItem } from "@/lib/trash";

type Row = TrashItem & { from: "crm" | "ops" };

export default function TrashPage() {
  const r = useRole();
  const a = useActor();
  const crm = useCRM();
  const ops = useOps();
  const hr = useHR();
  const [confirm, setConfirm] = useState<Row | "all" | null>(null);
  const [msg, setMsg] = useState("");

  if (!r.now || !crm || !ops) return <Loading />;
  if (!a.can("settings/trash")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />Only the Super Admin can open Trash.</div></Card>;

  const rows: Row[] = [
    ...crm.trashItems.map((t) => ({ ...t, from: "crm" as const })),
    ...ops.trashItems.map((t) => ({ ...t, from: "ops" as const })),
  ].sort((x, y) => y.deletedAt.localeCompare(x.deletedAt));

  const restore = (t: Row) => { (t.from === "crm" ? crm : ops).restoreTrash(t.id); setMsg(`${t.kind} restored: ${t.label}`); };
  const purge = (t: Row | "all") => {
    if (t === "all") { crm.purgeTrash("all"); ops.purgeTrash("all"); }
    else (t.from === "crm" ? crm : ops).purgeTrash(t.id);
    setConfirm(null);
  };

  return (
    <>
      <PageHeader
        title="Trash"
        subtitle="Deleted records wait here for 2 days, then they are removed for good."
        right={rows.length > 0 ? <Button variant="danger" onClick={() => setConfirm("all")}><Trash2 size={14} /> Empty Trash</Button> : undefined}
      />
      {msg && <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[13px] text-emerald-800">{msg}</div>}
      <Card>
        {rows.length === 0 ? <Empty>Trash is empty.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {rows.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Badge color="red">{t.kind}</Badge>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-navy-900">{t.label}</p>
                  <p className="text-xs text-slate-500">Deleted by {hr?.nameOf(t.deletedBy) || t.deletedBy || "—"} · {daysLeft(t)} day{daysLeft(t) === 1 ? "" : "s"} left</p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => restore(t)}><RotateCcw size={13} /> Restore</Button>
                <Button variant="danger" size="sm" onClick={() => setConfirm(t)}><Trash2 size={13} /> Delete for good</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {confirm && (
        <Modal title={confirm === "all" ? "Empty Trash?" : "Delete for good?"} onClose={() => setConfirm(null)} footer={<>
          <Button variant="secondary" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => purge(confirm)}>{confirm === "all" ? "Empty Trash" : "Delete for good"}</Button>
        </>}>
          <p className="text-[13px] text-slate-600">{confirm === "all" ? `All ${rows.length} items will be removed for good.` : <><b>{confirm.label}</b> will be removed for good.</>} This can&apos;t be undone. A backup copy is saved every night.</p>
        </Modal>
      )}
    </>
  );
}
