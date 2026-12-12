"use client";

import { X } from "lucide-react";
import { useEffect } from "react";

const base =
  "w-full rounded-xl border border-navy-100 bg-white px-3 py-2.5 text-[13px] text-navy-900 placeholder:text-navy-700/35 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:bg-navy-50/60 disabled:text-navy-700/50 sm:py-2";

export function Field({ label, error, hint, children, className = "" }: {
  label: string; error?: string; hint?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-navy-700/80">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-rose-600">{error}</span> : hint ? <span className="mt-1 block text-xs text-slate-400">{hint}</span> : null}
    </label>
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const { invalid, className = "", ...rest } = props;
  return <input {...rest} className={`${base} ${invalid ? "border-rose-400" : ""} ${className}`} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className = "", ...rest } = props;
  return <textarea {...rest} className={`${base} ${className}`} />;
}

export function Select({ options, className = "", ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: (string | { value: string; label: string })[] }) {
  return (
    <select {...rest} className={`${base} ${className}`}>
      {options.map((o) => typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Button({ variant = "primary", size = "md", className = "", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "navy" | "secondary" | "danger" | "ghost"; size?: "sm" | "md";
}) {
  const v = {
    primary: "bg-brand-600 text-white shadow-sm shadow-brand-900/20 hover:bg-brand-700 disabled:bg-slate-300 disabled:shadow-none",
    navy: "bg-navy-800 text-white hover:bg-navy-900",
    secondary: "border border-navy-100 bg-white text-navy-800 hover:bg-navy-50 disabled:text-slate-400",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
    ghost: "text-navy-700 hover:bg-navy-50",
  }[variant];
  const s = size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2.5 text-[13px] sm:py-2";
  return <button {...rest} className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed ${v} ${s} ${className}`} />;
}

export function Modal({ title, onClose, children, footer, wide }: {
  title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div role="dialog" className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/50 p-0 sm:items-center sm:p-4 print:hidden" onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()} className={`pb-safe max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}>
        <div className="flex items-center justify-between border-b border-navy-50 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-navy-900">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-navy-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: {
  tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (t: T) => void;
}) {
  return (
    <div className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0 print:hidden">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold transition ${
            value === t.id
              ? "bg-navy-900 text-white shadow-sm"
              : "bg-white text-navy-700/75 ring-1 ring-navy-100 hover:text-navy-900"
          }`}
        >
          {t.label}
          {t.count !== undefined && t.count > 0 && (
            <span className={`rounded-full px-1.5 text-[10px] font-bold ${value === t.id ? "bg-brand-400 text-white" : "bg-amber-100 text-amber-700"}`}>{t.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Loading() {
  return <div className="py-20 text-center text-sm text-slate-400">Loading…</div>;
}
