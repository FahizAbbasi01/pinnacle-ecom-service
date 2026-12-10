"use client";

import { useRef, useState } from "react";
import { FileText, Upload, Trash2, CheckCircle2, AlertCircle } from "lucide-react";
import { DOC_KINDS, type DocKind, type EmployeeDocument } from "@/lib/hr-types";
import { fmtDate } from "@/lib/dates";
import { Button, Select } from "../forms";
import { Badge } from "../ui";

const REQUIRED: DocKind[] = ["CNIC", "Father CNIC", "CV", "Last Education"];
const MAX_MB = 5;

export function missingDocs(docs: EmployeeDocument[]): DocKind[] {
  return REQUIRED.filter((k) => !docs.some((d) => d.kind === k));
}

/**
 * Documents list with upload. In sample mode only the file name and size are kept;
 * with the database connected the file goes to storage and the path is saved.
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
  const input = useRef<HTMLInputElement>(null);
  const missing = missingDocs(docs);

  const pick = (f?: File) => {
    if (!f) return;
    if (f.size > MAX_MB * 1024 * 1024) return setError(`File is larger than ${MAX_MB} MB`);
    if (!/\.(pdf|jpe?g|png|docx?)$/i.test(f.name)) return setError("Use PDF, JPG, PNG or Word files");
    setError("");
    onAdd({ kind, fileName: f.name, sizeKb: Math.round(f.size / 1024), uploadedAt: today, verified: false });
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
        <ul className="divide-y divide-slate-100">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2">
              <FileText size={16} className="shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-medium text-slate-800">{d.kind}</div>
                <div className="truncate text-xs text-slate-500">{d.fileName} · {d.sizeKb} KB · {fmtDate(d.uploadedAt)}</div>
              </div>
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
                <button onClick={() => onRemove(d.id)} className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${d.kind}`}>
                  <Trash2 size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canUpload && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <Select value={kind} onChange={(e) => setKind(e.target.value as DocKind)} options={DOC_KINDS} className="!w-44" />
          <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <Button type="button" variant="secondary" onClick={() => input.current?.click()}>
            <Upload size={14} /> Upload file
          </Button>
          <span className="text-xs text-slate-400">PDF, JPG, PNG or Word, max {MAX_MB} MB</span>
          {error && <span className="w-full text-xs text-rose-600">{error}</span>}
        </div>
      )}
    </div>
  );
}
