"use client";

import { useState } from "react";
import { Megaphone, Pin, PinOff, Plus, Trash2, AlertCircle } from "lucide-react";
import { useBilling } from "@/components/billing-store";
import { useActor } from "@/components/crm/common";
import { useQueryAction } from "@/components/quick-actions";
import { Button, Field, Input, Loading, Modal, Textarea } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { useRole } from "@/components/role-context";
import { fmtDt, ymd } from "@/lib/dates";

export default function NoticesPage() {
  const b = useBilling();
  const { now } = useRole();
  const { me, nameOf, can, isSA } = useActor();
  const [d, setD] = useState<{ title: string; body: string; pinned: boolean; important: boolean; tried: boolean } | null>(null);
  const [delNotice, setDelNotice] = useState<{ id: string; title: string } | null>(null);
  const canPost = can("notices", 2);
  useQueryAction("new", () => canPost && setD({ title: "", body: "", pinned: false, important: false, tried: false }));
  if (!b || !now) return <Loading />;
  const today = ymd(now);
  const list = [...b.notices].sort((x, y) => Number(y.pinned) - Number(x.pinned) || y.at.localeCompare(x.at));

  return (
    <>
      <PageHeader title="Notice Board" subtitle="Announcements from the management for all staff"
        right={canPost && <Button onClick={() => setD({ title: "", body: "", pinned: false, important: false, tried: false })}><Plus size={15} /> Post a notice</Button>} />
      {list.length === 0 ? <Card><Empty>No notices yet</Empty></Card> : (
        <div className="space-y-3">
          {list.map((n) => (
            <article key={n.id} className={`rounded-2xl bg-white p-4 ring-1 sm:p-5 ${n.important ? "ring-orange-200" : "ring-navy-100"}`}>
              <div className="flex items-start gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${n.important ? "bg-orange-100 text-orange-700" : "bg-navy-50 text-navy-700"}`}>{n.important ? <AlertCircle size={18} /> : <Megaphone size={18} />}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-[15px] font-bold text-navy-900">{n.title}</h2>
                    {n.pinned && <Badge color="brand"><Pin size={10} className="mr-0.5 inline" />Pinned</Badge>}
                    {n.important && <Badge color="amber">Important</Badge>}
                  </div>
                  <div className="text-xs text-slate-500">{nameOf(n.byId)} · {fmtDt(n.at, today)}</div>
                  <p className="mt-2 whitespace-pre-line text-[13px] leading-relaxed text-navy-800">{n.body}</p>
                </div>
                {canPost && (
                  <div className="flex gap-1 print:hidden">
                    <button className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-navy-50" aria-label={n.pinned ? "Unpin" : "Pin"} onClick={() => b.updateNotice(n.id, { pinned: !n.pinned })}>{n.pinned ? <PinOff size={15} /> : <Pin size={15} />}</button>
                    {isSA && <button className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Remove notice" onClick={() => setDelNotice({ id: n.id, title: n.title })}><Trash2 size={15} /></button>}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {d && (
        <Modal title="Post a notice" onClose={() => setD(null)} footer={<>
          <Button variant="secondary" onClick={() => setD(null)}>Cancel</Button>
          <Button onClick={() => {
            if (!d.title.trim() || !d.body.trim()) { setD({ ...d, tried: true }); return; }
            b.postNotice({ title: d.title.trim(), body: d.body.trim(), pinned: d.pinned, important: d.important, byId: me }); setD(null);
          }}>Post to everyone</Button>
        </>}>
          <div className="space-y-3">
            <Field label="Title *" error={d.tried && !d.title.trim() ? "Required" : ""}><Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></Field>
            <Field label="Notice *" error={d.tried && !d.body.trim() ? "Required" : ""}><Textarea rows={5} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} /></Field>
            <div className="flex flex-wrap gap-4 text-[13px]">
              <label className="flex items-center gap-2"><input type="checkbox" checked={d.pinned} onChange={(e) => setD({ ...d, pinned: e.target.checked })} /> Pin to the top</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={d.important} onChange={(e) => setD({ ...d, important: e.target.checked })} /> Mark as important</label>
            </div>
            <p className="text-xs text-slate-500">Everyone gets a notification in their bell.</p>
          </div>
        </Modal>
      )}

      {delNotice && (
        <Modal title="Delete this notice?" onClose={() => setDelNotice(null)} footer={<>
          <Button variant="secondary" onClick={() => setDelNotice(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => { b.deleteNotice(delNotice.id); setDelNotice(null); }}>Delete notice</Button>
        </>}>
          <p className="text-[13px] text-slate-600">“{delNotice.title}” will be removed. It is kept in the audit history (Settings → Activity &amp; Audit) with your name and the date.</p>
        </Modal>
      )}
    </>
  );
}
