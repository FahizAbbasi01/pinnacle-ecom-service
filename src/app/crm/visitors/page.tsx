"use client";

import { useQueryAction } from "@/components/quick-actions";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, LogOut, Plus, UserCheck, Users } from "lucide-react";
import { useCRM } from "@/components/crm-store";
import { useHR } from "@/components/hr-store";
import { useActor, PersonSelect, SearchInput, downloadCsv, PHONE_RE, CNIC_RE, formatPhone, formatCnic } from "@/components/crm/common";
import { Button, Field, Input, Loading, Modal } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { addDays, fmtDate, fmtTime, hoursBetween, fmtHours } from "@/lib/dates";

export default function VisitorsPage() {
  const crm = useCRM();
  const hr = useHR();
  const { me, nameOf, employees, can, scope, inScope, myDept } = useActor();
  const own = scope("crm/visitors") === "own";
  const isFull = can("crm/visitors", 3);
  const [date, setDate] = useState("");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [tried, setTried] = useState(false);
  useQueryAction("new", () => { if (canLog) { setTried(false); setAdding(true); } });
  const [v, setV] = useState({ name: "", phone: "", cnic: "", purpose: "", meetToId: "" });

  const canLog = can("crm/visitors", 2);
  const day = date || crm?.today || "";

  const rows = useMemo(() => {
    if (!crm) return [];
    const s = q.trim().toLowerCase();
    return crm.visitors
      .filter((x) => x.timeIn.startsWith(day) && inScope("crm/visitors", [x.meetToId, x.loggedById]) &&
        (!s || [x.name, x.phone, x.cnic, x.purpose, nameOf(x.meetToId)].some((f) => f.toLowerCase().includes(s))))
      .sort((a, b) => b.timeIn.localeCompare(a.timeIn));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crm, day, q, me, own, myDept]);

  if (!crm) return <Loading />;
  const inside = rows.filter((x) => !x.timeOut);
  const people = employees.map((e) => ({ id: e.id, name: `${e.name} – ${e.department}` }));
  const errs = {
    name: !v.name.trim() ? "Visitor name is required" : "",
    phone: !PHONE_RE.test(v.phone) ? "Use format 0300-1234567" : "",
    cnic: v.cnic && !CNIC_RE.test(v.cnic) ? "Use format 35202-1234567-1" : "",
    purpose: !v.purpose.trim() ? "Purpose is required" : "",
    meetToId: !v.meetToId ? "Choose who they are meeting" : "",
  };
  const save = () => {
    setTried(true);
    if (Object.values(errs).some(Boolean)) return;
    crm.addVisitor({ ...v, name: v.name.trim(), purpose: v.purpose.trim(), loggedById: me });
    setAdding(false); setDate("");
    setV({ name: "", phone: "", cnic: "", purpose: "", meetToId: "" });
  };

  return (
    <>
      <PageHeader
        title={own && !canLog ? "My Visitors" : "Visitor Register"}
        subtitle={own && !canLog ? "People who came to meet you" : "Reception log of everyone who visits the office"}
        right={canLog && (
          <div className="flex gap-2">
            {isFull && <Button variant="secondary" className="hidden sm:inline-flex" onClick={() => downloadCsv(`visitors-${day}.csv`, ["Visitor Name", "Contact no", "CNIC #", "Purpose", "Time IN", "Time OUT", "Meet To"], rows.map((x) => [x.name, x.phone, x.cnic, x.purpose, x.timeIn.replace("T", " "), x.timeOut?.replace("T", " "), nameOf(x.meetToId)]))}><Download size={14} /> Export</Button>}
            <Button onClick={() => { setTried(false); setAdding(true); }}><Plus size={15} /> Visitor IN</Button>
          </div>
        )}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={day === crm.today ? "Visitors today" : "Visitors this day"} value={String(rows.length)} icon={Users} color="amber" />
        <Stat label="Inside now" value={String(inside.length)} icon={UserCheck} tone={inside.length ? "warn" : "good"} hint={inside.length ? "Remember to log OUT" : "Everyone has left"} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setDate(addDays(day, -1))} aria-label="Previous day"><ChevronLeft size={14} /></Button>
        <Input type="date" value={day} max={crm.today} onChange={(e) => setDate(e.target.value)} className="!w-40" />
        <Button variant="secondary" size="sm" disabled={day >= crm.today} onClick={() => setDate(addDays(day, 1))} aria-label="Next day"><ChevronRight size={14} /></Button>
        <span className="text-[13px] text-slate-500">{fmtDate(day, { weekday: "long", day: "numeric", month: "long" })}</span>
      </div>

      <Card bodyClass="p-0">
        {!own && <div className="border-b border-navy-50 p-3"><SearchInput value={q} onChange={setQ} placeholder="Search visitor, number, CNIC, purpose, host" /></div>}
        {rows.length === 0 ? <Empty>No visitors {day === crm.today ? "yet today" : "on this day"}</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-navy-900">{x.name}</span>
                    {x.timeOut ? <Badge>Left</Badge> : <Badge color="green">Inside</Badge>}
                  </div>
                  <div className="text-xs text-slate-500">{x.purpose} · meets <b className="font-semibold text-navy-800">{nameOf(x.meetToId)}</b></div>
                  <div className="tabular text-xs text-slate-400">
                    {x.phone}{canLog && x.cnic ? ` · CNIC ${x.cnic}` : ""}
                  </div>
                </div>
                <div className="tabular text-right text-xs">
                  <div className="font-semibold text-navy-900">IN {fmtTime(x.timeIn.slice(11))}</div>
                  <div className="text-slate-500">{x.timeOut ? `OUT ${fmtTime(x.timeOut.slice(11))} · ${fmtHours(hoursBetween(x.timeIn.slice(11), x.timeOut.slice(11)))}` : "—"}</div>
                </div>
                {canLog && !x.timeOut && x.timeIn.startsWith(crm.today) && (
                  <Button size="sm" variant="secondary" onClick={() => crm.checkOutVisitor(x.id)}><LogOut size={13} /> OUT</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {adding && (
        <Modal title="Visitor IN" onClose={() => setAdding(false)} footer={<>
          <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
          <Button onClick={save}>Log IN now</Button>
        </>}>
          <div className="space-y-3">
            <Field label="Visitor name *" error={tried ? errs.name : ""}><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Contact no *" error={tried ? errs.phone : ""}><Input inputMode="tel" placeholder="0300-1234567" value={v.phone} onChange={(e) => setV({ ...v, phone: formatPhone(e.target.value) })} /></Field>
              <Field label="CNIC #" error={tried ? errs.cnic : ""}><Input inputMode="numeric" placeholder="35202-1234567-1" value={v.cnic} onChange={(e) => setV({ ...v, cnic: formatCnic(e.target.value) })} /></Field>
            </div>
            <Field label="Purpose of visit *" error={tried ? errs.purpose : ""}><Input value={v.purpose} placeholder="e.g. Client meeting, interview, delivery" onChange={(e) => setV({ ...v, purpose: e.target.value })} /></Field>
            <Field label="Meet to *" error={tried ? errs.meetToId : ""}><PersonSelect value={v.meetToId} onChange={(id) => setV({ ...v, meetToId: id })} people={people} allLabel="Choose employee…" /></Field>
            <p className="text-xs text-slate-500">Time IN is recorded automatically. Tap OUT when they leave.</p>
          </div>
        </Modal>
      )}
    </>
  );
}
