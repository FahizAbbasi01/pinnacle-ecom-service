"use client";

import { Search } from "lucide-react";
import { effectivePerm } from "@/lib/access";
import { useRole } from "../role-context";
import { useHR } from "../hr-store";
import { useCRM } from "../crm-store";
import { Input, Select } from "../forms";

export type CRM = NonNullable<ReturnType<typeof useCRM>>;

/**
 * Who is using the app right now and what they may do.
 * `can(slug, level)` – 1 view, 2 add & edit, 3 full control.
 * `inScope(slug, ownerIds)` – is a record (owned by these employees) inside this person's "own / department / everyone" range?
 */
export function useActor() {
  const r = useRole();
  const hr = useHR();
  const me = r.me;
  const myDept = hr?.employee(me)?.department;
  const deptOf = (id: string) => hr?.employee(id)?.department;
  const inScope = (slug: string, owners: (string | undefined)[]) => {
    const p = r.perm(slug);
    if (p.level < 1) return false;
    if (p.scope === "all") return true;
    if (p.scope === "own") return owners.includes(me);
    return owners.some((o) => !!o && (o === me || (!!myDept && deptOf(o) === myDept)));
  };
  const active = hr?.employees.filter((e) => e.filingStatus === "Active") ?? [];
  /**
   * Everyone a ticket can be given to: every department except General Staff
   * (anyone whose login can open Complaints). Sorted by department, supervisors
   * first, so reception can quickly pick "Sales – Usman (Supervisor)".
   */
  const ticketPeople = active
    .map((e) => {
      const acc = r.accounts[e.id];
      const prof = r.profiles.find((p) => p.id === acc?.profileId);
      const ok = !!acc && !acc.suspended && effectivePerm(prof, acc, "crm/complaints").level >= 1;
      const head = prof?.id === "supervisor" || prof?.id === "admin" || prof?.id === "superadmin";
      return { e, ok, head, tag: prof?.id === "supervisor" ? " (Supervisor)" : prof?.id === "admin" ? " (Admin)" : prof?.id === "superadmin" ? " (Super Admin)" : "" };
    })
    .filter((x) => x.ok)
    .sort((a, b) => a.e.department.localeCompare(b.e.department) || Number(b.head) - Number(a.head) || a.e.name.localeCompare(b.e.name))
    .map((x) => ({ id: x.e.id, name: `${x.e.department} – ${x.e.name}${x.tag}${x.e.id === me ? " (me)" : ""}`, dept: x.e.department }));
  return {
    ticketPeople,
    role: r.role,
    me,
    myName: hr?.nameOf(me) ?? "",
    myDept,
    can: r.can,
    perm: r.perm,
    scope: (slug: string) => r.perm(slug).scope,
    inScope,
    seesSalary: r.seesSalary,
    canApprove: r.canApprove,
    /** The real Super Admin panel (owner). */
    isSA: r.role === "superadmin",
    isAdmin: r.role === "admin",
    nameOf: (id: string) => hr?.nameOf(id) ?? id,
    employees: active,
  };
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative min-w-0 flex-1 basis-full sm:basis-60">
      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-navy-700/40" />
      <Input placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="pl-9" />
    </div>
  );
}

export function PersonSelect({ value, onChange, people, allLabel, className = "" }: {
  value: string; onChange: (v: string) => void; people: { id: string; name: string }[]; allLabel?: string; className?: string;
}) {
  return (
    <Select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
      options={[...(allLabel ? [{ value: "", label: allLabel }] : []), ...people.map((p) => ({ value: p.id, label: p.name }))]}
    />
  );
}

/** Pill filter row (scrolls sideways on phones). */
export function Pills<T extends string>({ value, onChange, items }: {
  value: T; onChange: (v: T) => void; items: { id: T; label: string; count?: number }[];
}) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
      {items.map((i) => (
        <button
          key={i.id}
          data-keep
          onClick={() => onChange(i.id)}
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
            value === i.id ? "bg-navy-900 text-white" : "bg-white text-navy-700/75 ring-1 ring-navy-100 hover:text-navy-900"
          }`}
        >
          {i.label}
          {i.count !== undefined && (
            <span className={`tabular rounded-full px-1.5 text-[10px] font-bold ${value === i.id ? "bg-white/20" : "bg-navy-50 text-navy-700"}`}>{i.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export function downloadCsv(filename: string, header: string[], rows: (string | number | undefined)[][]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [header.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = filename;
  a.click();
}

/** Minimal CSV parser (handles quotes and commas inside quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export const PHONE_RE = /^03\d{2}-\d{7}$/;
export const CNIC_RE = /^\d{5}-\d{7}-\d$/;

/** 03001234567 → 0300-1234567 */
export function formatPhone(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
}
export function formatCnic(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 13);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join("-");
}

/** WhatsApp click-to-chat link for a Pakistani mobile number. */
export function waLink(phone: string) {
  const d = phone.replace(/\D/g, "");
  return `https://wa.me/92${d.replace(/^0/, "")}`;
}
