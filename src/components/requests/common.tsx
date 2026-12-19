"use client";

import { useRef, useState } from "react";
import { prepareUpload } from "@/lib/upload-limits";
import { FileText, Paperclip, X } from "lucide-react";
import { useRole } from "../role-context";
import { useHR } from "../hr-store";
import { Badge } from "../ui";
import { REQUEST_STATUS, type Attachment, type RequestStatus } from "@/lib/request-types";

export const MAX_FILE = 500 * 1024; // 500 KB each – attachments are saved inside the request
export const MAX_FILES = 5;

export function RequestStatusBadge({ s }: { s: RequestStatus }) {
  return <Badge color={REQUEST_STATUS[s].color}>{REQUEST_STATUS[s].label}</Badge>;
}

/** Everyone a request can be sent or forwarded to: active staff with a working login. */
export function useRequestPeople() {
  const r = useRole();
  const hr = useHR();
  const list = (hr?.employees ?? [])
    .filter((e) => e.filingStatus === "Active" && r.accounts[e.id] && !r.accounts[e.id].suspended)
    .map((e) => {
      const pid = r.accounts[e.id].profileId;
      const tag = pid === "superadmin" ? " (Super Admin)" : pid === "admin" ? " (Admin)" : pid === "supervisor" ? " (Supervisor)" : "";
      const head = pid === "superadmin" ? 0 : pid === "admin" ? 1 : pid === "supervisor" ? 2 : 3;
      return { id: e.id, dept: e.department, head, name: `${e.department} – ${e.name}${tag}` };
    })
    .sort((a, b) => a.head - b.head || a.dept.localeCompare(b.dept) || a.name.localeCompare(b.name));
  return list;
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Pick files (photos, PDFs, documents) and keep them as data URLs. */
export function AttachPicker({ files, onChange, compact = false }: { files: Attachment[]; onChange: (f: Attachment[]) => void; compact?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  const add = async (list: FileList | null) => {
    if (!list) return;
    setErr("");
    const out = [...files];
    for (const f of Array.from(list)) {
      if (out.length >= MAX_FILES) { setErr(`Up to ${MAX_FILES} files.`); break; }
      const ready = await prepareUpload(f, { maxKb: MAX_FILE / 1024, maxSide: 1280 });
      if (!ready.file) { setErr(ready.error ?? `${f.name} is too large.`); continue; }
      const small = ready.file;
      const dataUrl = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(small); });
      out.push({ name: small.name, type: small.type, size: small.size, dataUrl });
    }
    onChange(out);
    if (ref.current) ref.current.value = "";
  };
  return (
    <div>
      <input ref={ref} type="file" multiple className="hidden" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={(e) => add(e.target.files)} />
      <button type="button" data-keep onClick={() => ref.current?.click()}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-dashed border-navy-200 bg-white font-semibold text-navy-700 hover:bg-navy-50 ${compact ? "px-2.5 py-2 text-xs" : "px-3 py-2 text-[13px]"}`}>
        <Paperclip size={14} /> {compact ? "" : "Attach files"}
      </button>
      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-1.5 rounded-lg bg-navy-50 px-2 py-1 text-xs text-navy-800">
              <FileText size={12} /> <span className="max-w-[160px] truncate">{f.name}</span> <span className="text-slate-400">{kb(f.size)}</span>
              <button type="button" data-keep aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))}><X size={12} /></button>
            </li>
          ))}
        </ul>
      )}
      {err && <div className="mt-1 text-xs text-rose-600">{err}</div>}
    </div>
  );
}

/** Show attachments: photos as thumbnails, other files as download chips. */
export function AttachmentList({ files }: { files?: Attachment[] }) {
  if (!files?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {files.map((f, i) => f.type.startsWith("image/") ? (
        <a key={i} href={f.dataUrl} download={f.name} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg ring-1 ring-navy-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={f.dataUrl} alt={f.name} className="h-24 w-24 object-cover" />
        </a>
      ) : (
        <a key={i} href={f.dataUrl} download={f.name} className="flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 ring-1 ring-navy-100 hover:bg-navy-50">
          <FileText size={13} className="text-brand-600" /> <span className="max-w-[180px] truncate">{f.name}</span> <span className="font-normal text-slate-400">{kb(f.size)}</span>
        </a>
      ))}
    </div>
  );
}
