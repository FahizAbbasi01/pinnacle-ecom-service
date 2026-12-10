"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Bell, Building2, Menu, X } from "lucide-react";
import { ROLES, navForRole, type Role } from "@/lib/roles";
import { initials } from "@/lib/format";
import { useRole } from "./role-context";
import { useHR } from "./hr-store";

export function Shell({ children }: { children: React.ReactNode }) {
  const { role, setRole } = useRole();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const person = ROLES.find((r) => r.id === role)!;
  const groups = navForRole(role);
  const hr = useHR();

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-600 text-white">
          <Building2 size={18} />
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold text-slate-900">Pinnacle Office</div>
          <div className="text-[11px] text-slate-500">Ecom Services SMC</div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-6">
        {groups.map((g) => (
          <div key={g.title} className="mt-4 first:mt-1">
            <div className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {g.title}
            </div>
            {g.items.map((item) => {
              const href = "/" + item.slug;
              const active = pathname === href || pathname.startsWith(href + "/") || (item.slug === "dashboard" && pathname === "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.slug}
                  href={href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] ${
                    active
                      ? "bg-brand-50 font-medium text-brand-700"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon size={16} className={active ? "text-brand-600" : "text-slate-400"} />
                  {item.labels[role]}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
      <div className="border-t border-slate-100 px-5 py-3">
        <button
          onClick={() => { if (confirm("Reset all sample data? Your changes in this browser will be lost.")) hr?.resetSample(); }}
          className="text-[11px] text-slate-400 hover:text-slate-600"
        >
          Sample data · Reset
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 border-r border-slate-200 bg-white lg:block">
        {sidebar}
      </aside>

      {/* Mobile sidebar */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 bg-white shadow-xl">
            <button className="absolute right-3 top-5 text-slate-500" onClick={() => setOpen(false)} aria-label="Close menu">
              <X size={18} />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button className="text-slate-600 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-slate-500 sm:inline">Preview as</span>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">
              {ROLES.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRole(r.id as Role)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    role === r.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-auto flex items-center gap-4">
            <button className="relative text-slate-500 hover:text-slate-800" aria-label="Notifications">
              <Bell size={18} />
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-rose-500" />
            </button>
            <div className="flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
                {initials(person.person)}
              </div>
              <div className="hidden leading-tight sm:block">
                <div className="text-[13px] font-medium text-slate-900">{person.person}</div>
                <div className="text-[11px] text-slate-500">{person.label}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
