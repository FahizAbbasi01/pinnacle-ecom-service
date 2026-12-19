"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Upload, Trash2, CheckCircle2, AlertCircle, Download, Eye, Loader2 } from "lucide-react";
import { DOC_KINDS, type DocKind, type EmployeeDocument } from "@/lib/hr-types";
import { fmtDate } from "@/lib/dates";
import { Button, Modal, Select } from "../forms";
import { deleteFile, getFile, newFileId, putFile } from "@/lib/file-store";
import { MAX_UPLOAD_KB, prepareUpload } from "@/lib/upload-limits";
import { Badge } from "../ui";

const REQUIRED: DocKind[] = ["CNIC", "Father CNIC", "CV", "Last Education"];
const MAX_MB = MAX_UPLOAD_KB / 1024;

export function missingDocs(docs: EmployeeDocument[]): DocKind[] {
  return REQUIRED.filter((k) => !docs.some((d) => d.kind === k));
}

/**
 * Documents list with upload. The file itself is saved (in this browser for now,
 * in cloud storage once the database is connected) and opens in a preview.
 */
export function DocumentsEditor({ docs, today, canUpload, canVerify, canRemove, onAdd, onRemove, onVerify }: {
  docs: EmployeeDocument[];
  today: string;
  canUpload: boolean;
  canVerify: boolean;
  canRemove: boolean;
  onAdd: (d: Omit<EmployeeDocument, "id">) => void;
  onRemove: (id: string) => void;
  onVerify: (id: string, v: boolean) => void;
}) {
  const [kind, setKind] = useState<DocKind>(missingDocs(docs)[0] ?? "Other");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<EmployeeDocument | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const missing = missingDocs(docs);

  const pick = async (raw?: File) => {
    if (!raw) return;
    if (!/\.(pdf|jpe?g|png|docx?)$/i.test(raw.name)) return setError("Use PDF, JPG, PNG or Word files");
    setError("");
    setBusy(true);
    const ready = await prepareUpload(raw);
    if (!ready.file) { setBusy(false); if (input.current) input.current.value = ""; return setError(ready.error ?? "File too large"); }
    const f = ready.file;
    const fileId = newFileId();
    try { await putFile(fileId, f); } catch { setBusy(false); return setError("Could not save the file in this browser. Try a smaller file."); }
    setBusy(false);
    onAdd({ kind, fileName: f.name, sizeKb: Math.max(1, Math.round(f.size / 1024)), uploadedAt: today, verified: false, fileId, mime: f.type });
    const next = missing.filter((k) => k !== kind)[0];
    if (next) setKind(next);
    if (input.current) input.current.value = "";
  };

  return (
    <div>
      {missing.length > 0 && (
        <div className="mb-3 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertCircle size={14} className="mt-px shrink-0" /> Missing: {missing.join(", ")}
        </div>
      )}
      {docs.length === 0 ? (
        <div className="py-3 text-center text-[13px] text-slate-400">No documents uploaded</div>
      ) : (
        <ul className="divide-y divide-navy-50">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2">
              <button type="button" data-keep onClick={() => setView(d)} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left hover:bg-navy-50/60" aria-label={`Open ${d.kind}`}>
                <FileText size={16} className="shrink-0 text-brand-600" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-navy-800">{d.kind} <Eye size={12} className="text-brand-600 print:hidden" /></div>
                  <div className="truncate text-xs text-slate-500">{d.fileName} · {d.sizeKb} KB · {fmtDate(d.uploadedAt)}</div>
                </div>
              </button>
              {d.verified ? (
                <Badge color="green"><CheckCircle2 size={11} className="mr-1" />Verified</Badge>
              ) : (
                <Badge color="amber">Not verified</Badge>
              )}
              {canVerify && (
                <Button size="sm" variant="ghost" onClick={() => onVerify(d.id, !d.verified)}>
                  {d.verified ? "Unverify" : "Verify"}
                </Button>
              )}
              {canRemove && (
                <button onClick={() => { if (d.fileId) deleteFile(d.fileId); onRemove(d.id); }} className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${d.kind}`}>
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canUpload && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-navy-50 pt-3">
          <Select value={kind} onChange={(e) => setKind(e.target.value as DocKind)} options={DOC_KINDS} className="!w-44" />
          <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <Button type="button" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />} Upload file
          </Button>
          <span className="text-xs text-slate-400">PDF, JPG, PNG or Word, max {MAX_MB} MB · photos are shrunk automatically</span>
          {error && <span className="w-full text-xs text-rose-600">{error}</span>}
        </div>
      )}
      {view && <DocViewer doc={view} onClose={() => setView(null)} />}
    </div>
  );
}

/** Preview a document: photos and PDFs open inside the portal, other files download. */
function DocViewer({ doc, onClose }: { doc: EmployeeDocument; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  useEffect(() => {
    let u: string | null = null;
    let alive = true;
    (async () => {
      const blob = doc.fileId ? await getFile(doc.fileId).catch(() => undefined) : undefined;
      if (!alive) return;
      if (!blob) return setState("missing");
      u = URL.createObjectURL(blob);
      setUrl(u);
      setState("ready");
    })();
    return () => { alive = false; if (u) URL.revokeObjectURL(u); };
  }, [doc.fileId]);
  const mime = doc.mime ?? "";
  const isImg = mime.startsWith("image/") || /\.(jpe?g|png)$/i.test(doc.fileName);
  const isPdf = mime === "application/pdf" || /\.pdf$/i.test(doc.fileName);
  return (
    <Modal wide title={`${doc.kind} – ${doc.fileName}`} onClose={onClose} footer={<>
      {url && <a href={url} download={doc.fileName}><Button variant="secondary"><Download size={14} /> Download</Button></a>}
      {url && <a href={url} target="_blank" rel="noreferrer"><Button variant="secondary"><Eye size={14} /> Open in new tab</Button></a>}
      <Button onClick={onClose}>Close</Button>
    </>}>
      {state === "loading" && <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /></div>}
      {state === "missing" && (
        <div className="flex flex-col items-center gap-2 py-12 text-center text-[13px] text-slate-600">
          <FileText size={28} className="text-slate-300" />
          <b className="text-navy-900">No file attached to this record</b>
          <span className="max-w-sm text-slate-500">This is sample data (or it was added on another computer before the database). Upload the real file again and it will open here.</span>
        </div>
      )}
      {state === "ready" && url && (isImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={doc.fileName} className="mx-auto max-h-[70vh] rounded-lg object-contain" />
      ) : isPdf ? (
        <iframe src={url} title={doc.fileName} className="h-[70vh] w-full rounded-lg ring-1 ring-navy-100" />
      ) : (
        <div className="py-12 text-center text-[13px] text-slate-600">Word files can't be previewed here. Use <b>Download</b> to open it.</div>
      ))}
    </Modal>
  );
}
