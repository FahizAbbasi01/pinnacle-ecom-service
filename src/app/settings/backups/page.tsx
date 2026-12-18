"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CloudOff, DatabaseBackup, Download, Lock, Play, XCircle } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useActor } from "@/components/crm/common";
import { Button, Loading } from "@/components/forms";
import { Badge, Card, Empty, PageHeader, Stat } from "@/components/ui";
import { fmtDt } from "@/lib/dates";
import { STORE_KEYS } from "@/lib/backup-local";

type Copy = { key: string; size: number; at: string };
type Entry = { at: string; ok: boolean; key?: string; bytes?: number; files?: number; error?: string; by: string };
type Status = { supabase: boolean; r2: boolean; history: Entry[]; copies: { daily: Copy[]; monthly: Copy[]; files: number } | null; keepDays?: number; keepYears?: number };

const pk = (iso: string) => (iso ? new Date(Date.parse(iso) + 5 * 3600_000).toISOString().slice(0, 16) : "");
const size = (b = 0) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);

function Check({ ok, label, hint }: { ok: boolean; label: string; hint: string }) {
  return (
    <li className="flex items-start gap-2.5 py-2">
      {ok ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" /> : <XCircle size={18} className="mt-0.5 shrink-0 text-rose-500" />}
      <div><p className="text-[13px] font-semibold text-navy-900">{label}</p><p className="text-xs text-slate-500">{hint}</p></div>
    </li>
  );
}

export default function BackupsPage() {
  const r = useRole();
  const a = useActor();
  const [st, setSt] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const load = async () => {
    if (!r.remoteMode) { setSt({ supabase: false, r2: false, history: [], copies: null }); return; }
    try { setSt(await (await fetch("/api/backups", { cache: "no-store" })).json()); } catch { setSt({ supabase: true, r2: false, history: [], copies: null }); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (r.now) load(); }, [r.now, r.remoteMode]);

  if (!r.now || !st) return <Loading />;
  if (!a.can("settings/backups")) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />Only the Super Admin can manage backups.</div></Card>;

  const runNow = async () => {
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/backups", { method: "POST" });
      const j = await res.json();
      setMsg(j.ok ? `Backup saved: ${j.key} (${size(j.bytes)})` : `Backup failed: ${j.error ?? "unknown error"}`);
    } catch { setMsg("Backup failed: no connection"); }
    setBusy(false); load();
  };

  /** Sample mode: download everything stored in this browser. */
  const downloadLocal = () => {
    const data: Record<string, unknown> = {};
    for (const k of STORE_KEYS) { try { const v = localStorage.getItem(k); if (v) data[k] = JSON.parse(v); } catch {} }
    const blob = new Blob([JSON.stringify({ format: "pinnacle-sample-backup-1", createdAt: new Date().toISOString(), stores: data }, null, 1)], { type: "application/json" });
    const u = URL.createObjectURL(blob);
    const el = document.createElement("a"); el.href = u; el.download = `pinnacle-sample-backup.json`; el.click(); URL.revokeObjectURL(u);
  };

  const last = st.history[0];
  const lastOk = st.history.find((x) => x.ok);
  const lastOkAge = lastOk ? (Date.now() - Date.parse(lastOk.at)) / 3600_000 : Infinity;

  return (
    <>
      <PageHeader title="Backups" subtitle="Nightly at 2:00 AM · kept in a separate cloud (Cloudflare R2) · daily 90 days, monthly 7 years"
        right={<div className="flex gap-2">
          {r.remoteMode ? <>
            <a href="/api/backups/download"><Button variant="secondary"><Download size={15} /> Download current data</Button></a>
            <Button onClick={runNow} disabled={busy || !st.r2}><Play size={15} /> {busy ? "Backing up…" : "Back up now"}</Button>
          </> : <Button variant="secondary" onClick={downloadLocal}><Download size={15} /> Download sample data</Button>}
        </div>} />

      {msg && <div className={`mb-4 rounded-lg px-4 py-2.5 text-sm ${msg.startsWith("Backup saved") ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{msg}</div>}

      {!r.remoteMode && (
        <Card className="mb-4"><div className="flex items-start gap-3"><CloudOff className="mt-0.5 shrink-0 text-amber-500" />
          <p className="text-sm text-slate-700">The portal is running in <b>sample mode</b> – data lives only in this browser, so nightly backups are off. When the database (Supabase) and Cloudflare R2 keys are added in Vercel, this page shows every backup and lets you download any of them.</p>
        </div></Card>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Last backup" value={last ? (last.ok ? "OK" : "Failed") : "None yet"} icon={DatabaseBackup} tone={!last ? "warn" : last.ok ? "good" : "bad"} hint={last ? fmtDt(pk(last.at)) : undefined} />
        <Stat label="Daily copies" value={String(st.copies?.daily.length ?? 0)} icon={DatabaseBackup} color="sky" hint={`kept ${st.keepDays ?? 90} days`} />
        <Stat label="Monthly copies" value={String(st.copies?.monthly.length ?? 0)} icon={DatabaseBackup} color="indigo" hint={`kept ${st.keepYears ?? 7} years`} />
        <Stat label="Files copied" value={String(st.copies?.files ?? 0)} icon={DatabaseBackup} color="teal" hint="documents & receipts" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card title="Setup check">
          <ul className="divide-y divide-navy-50">
            <Check ok={st.supabase} label="Database connected" hint="Supabase keys in Vercel" />
            <Check ok={st.r2} label="Backup storage connected" hint="R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in Vercel" />
            <Check ok={lastOkAge < 30} label="Backup in the last 24 hours" hint={lastOk ? `Last good: ${fmtDt(pk(lastOk.at))}` : "No successful backup yet"} />
          </ul>
        </Card>
        <Card title="Stored copies" className="xl:col-span-2" bodyClass="p-0">
          {!st.copies || (st.copies.daily.length + st.copies.monthly.length) === 0 ? <Empty>No copies yet</Empty> : (
            <ul className="max-h-96 divide-y divide-navy-50 overflow-auto">
              {[...st.copies.monthly.map((c) => ({ ...c, kind: "Monthly" })), ...st.copies.daily.map((c) => ({ ...c, kind: "Daily" }))].map((c) => (
                <li key={c.key} className="flex items-center gap-3 px-4 py-2 text-[13px]">
                  <Badge color={c.kind === "Monthly" ? "navy" : "gray"}>{c.kind}</Badge>
                  <span className="flex-1 font-semibold text-navy-900">{c.key.replace(/^.*\//, "").replace(".json.gz", "")}</span>
                  <span className="text-xs text-slate-500">{size(c.size)}</span>
                  <a className="text-xs font-semibold text-teal-700 hover:underline" href={`/api/backups/download?key=${encodeURIComponent(c.key)}`}>Download</a>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Backup history" className="mt-4" bodyClass="p-0">
        {st.history.length === 0 ? <Empty>No backups have run yet</Empty> : (
          <ul className="divide-y divide-navy-50">
            {st.history.slice(0, 30).map((h, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-2 text-[13px]">
                {h.ok ? <CheckCircle2 size={16} className="text-emerald-600" /> : <XCircle size={16} className="text-rose-500" />}
                <span className="tabular w-36 text-xs text-slate-500">{fmtDt(pk(h.at))}</span>
                <span className="flex-1">{h.ok ? `${h.key} · ${size(h.bytes)}${h.files ? ` · ${h.files} new files` : ""}` : <span className="text-rose-700">{h.error}</span>}</span>
                <span className="text-xs text-slate-500">{h.by === "system" ? "Automatic" : a.nameOf(h.by)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="mt-3 text-xs text-slate-500">If a backup fails, the Super Admin gets a bell alert. To restore, download a copy and contact your developer – restoring replaces live data, so it is never a one-click button.</p>
    </>
  );
}
