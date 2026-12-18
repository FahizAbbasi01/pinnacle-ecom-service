"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, History, Lock, RefreshCw } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useOffice } from "@/components/office-store";
import { useActor, SearchInput, downloadCsv } from "@/components/crm/common";
import { Button, Loading, Select } from "@/components/forms";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { fmtDt } from "@/lib/dates";

type Row = { id: string; at: string; actor: string; area: string; action: string; detail: string; old?: unknown; new?: unknown; ip?: string | null };
type ApiRow = { id: number; created_at: string; actor_id: string | null; area: string; action: string; detail: string | null; record_id?: string | null; old_values?: unknown; new_values?: unknown; ip_address?: string | null };

const AREA: Record<string, string> = { billing: "Billing", payroll: "Payroll", ops: "Tasks & Expenses", office: "Office settings", access: "Logins & access", hr: "HR", crm: "CRM", requests: "Requests", auth: "Sign-in", backups: "Backups", files: "Files" };
const ACTION_TONE: Record<string, "green" | "amber" | "red" | "gray" | "blue"> = { create: "green", update: "amber", archive: "red", login: "blue", login_failed: "red", download: "blue", run: "green" };
const pk = (iso: string) => new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(0, 16);

function Values({ v }: { v: unknown }) {
  if (v === null || v === undefined) return <span className="text-slate-400">—</span>;
  return <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-50 p-2 text-[11px] text-slate-700">{JSON.stringify(v, null, 1)}</pre>;
}

export default function AuditPage() {
  const r = useRole();
  const office = useOffice();
  const a = useActor();
  const [remote, setRemote] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [area, setArea] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const load = async () => {
    if (!r.remoteMode) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/audit?${new URLSearchParams({ ...(area ? { area } : {}), ...(q ? { q } : {}) })}`, { cache: "no-store" });
      const j = await res.json();
      setRemote((j.rows as ApiRow[] ?? []).map((x) => ({ id: String(x.id), at: pk(x.created_at), actor: x.actor_id ?? "system", area: x.area, action: x.action, detail: x.record_id ?? x.detail ?? "", old: x.old_values, new: x.new_values, ip: x.ip_address })));
    } catch { setRemote([]); }
    setBusy(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [r.remoteMode, area]);

  // Sample mode: the change logs kept in this browser.
  const local = useMemo<Row[]>(() => [
    ...(office?.log ?? []).map((l, i) => ({ id: `o${i}`, at: l.at, actor: l.byId, area: l.area === "Office Policy" ? "office" : l.area === "Service Charges" ? "office" : "billing", action: "update", detail: l.text })),
    ...r.log.map((l, i) => ({ id: `a${i}`, at: l.at, actor: l.byId, area: "access", action: "update", detail: l.text })),
  ].sort((x, y) => y.at.localeCompare(x.at)), [office, r.log]);

  if (!office) return <Loading />;
  if (!a.can("settings/audit")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />Only the Super Admin can see the audit log.</div></Card>;

  const rows = (r.remoteMode ? remote ?? [] : local).filter((x) => (!area || x.area === area) && (!q || `${x.detail} ${a.nameOf(x.actor)}`.toLowerCase().includes(q.toLowerCase())));
  const areas = [...new Set([...Object.keys(AREA), ...rows.map((x) => x.area)])];

  return (
    <>
      <PageHeader title="Audit Log" subtitle={r.remoteMode ? "Every save on the live portal · newest first · read-only" : "Sample mode – showing changes kept in this browser"}
        right={<div className="flex gap-2">
          {r.remoteMode && <Button variant="secondary" onClick={load} disabled={busy}><RefreshCw size={15} className={busy ? "animate-spin" : ""} /> Refresh</Button>}
          <Button variant="secondary" onClick={() => downloadCsv("audit-log.csv", ["When", "Who", "Area", "Action", "Record", "Old", "New", "IP"], rows.map((x) => [x.at, a.nameOf(x.actor), AREA[x.area] ?? x.area, x.action, x.detail, x.old ? JSON.stringify(x.old) : "", x.new ? JSON.stringify(x.new) : "", x.ip ?? ""]))}><Download size={15} /> CSV</Button>
        </div>} />
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="w-full sm:w-72"><SearchInput value={q} onChange={setQ} placeholder="Search record or person…" /></div>
        <Select value={area} onChange={(e) => setArea(e.target.value)} className="!w-52" options={[{ value: "", label: "All areas" }, ...areas.map((x) => ({ value: x, label: AREA[x] ?? x }))]} />
      </div>
      <Card bodyClass="p-0">
        {rows.length === 0 ? <Empty>{busy ? "Loading…" : "No entries"}</Empty> : (
          <ul className="divide-y divide-navy-50">
            {rows.map((x) => {
              const has = x.old !== undefined && x.old !== null || x.new !== undefined && x.new !== null;
              return (
                <li key={x.id} className="px-4 py-2.5">
                  <button type="button" className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left" onClick={() => has && setOpen(open === x.id ? null : x.id)}>
                    <History size={14} className="text-slate-400" />
                    <span className="tabular w-36 text-xs text-slate-500">{fmtDt(x.at)}</span>
                    <b className="text-[13px] text-navy-900">{x.actor === "system" ? "System" : a.nameOf(x.actor)}</b>
                    <Badge color="gray">{AREA[x.area] ?? x.area}</Badge>
                    <Badge color={ACTION_TONE[x.action] ?? "gray"}>{x.action}</Badge>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-slate-700">{x.detail}</span>
                    {has && <span className="text-xs font-semibold text-teal-700">{open === x.id ? "Hide" : "Old / new"}</span>}
                  </button>
                  {open === x.id && (
                    <div className="mt-2 grid gap-2 md:grid-cols-2">
                      <div><p className="mb-1 text-[11px] font-semibold uppercase text-rose-700">Before</p><Values v={x.old} /></div>
                      <div><p className="mb-1 text-[11px] font-semibold uppercase text-emerald-700">After</p><Values v={x.new} /></div>
                      {x.ip && <p className="text-[11px] text-slate-500">IP {x.ip}</p>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
