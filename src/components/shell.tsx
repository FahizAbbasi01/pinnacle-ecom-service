"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, MoreHorizontal, Plus, X } from "lucide-react";
import { ActionTile, QUICK_ACTIONS } from "./quick-actions";
import { MOBILE_TABS, ROLES, findNavItem, navForRole, type Role } from "@/lib/roles";
import { initials } from "@/lib/format";
import { useRole } from "./role-context";
import { useHR } from "./hr-store";
import { useCRM } from "./crm-store";
import { MODULE_TONE, TONE } from "@/lib/module-meta";

function isActive(pathname: string, slug: string) {
  const href = "/" + slug;
  return pathname === href || pathname.startsWith(href + "/") || (slug === "dashboard" && pathname === "/");
}

function BrandBlock() {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white p-1.5 shadow-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-mark.png" alt="Pinnacle Ecom Service" className="h-full w-auto" />
      </div>
      <div className="leading-tight">
        <div className="text-[13px] font-bold tracking-wide text-white">PINNACLE ECOM</div>
        <div className="text-[10px] font-medium uppercase tracking-wider text-brand-200">Office · CRM & HRM</div>
      </div>
    </div>
  );
}

function RoleSwitch({ role, setRole, compact = false }: { role: Role; setRole: (r: Role) => void; compact?: boolean }) {
  return (
    <div className="flex rounded-full bg-navy-50 p-0.5 text-xs ring-1 ring-navy-100">
      {ROLES.map((r) => (
        <button
          key={r.id}
          onClick={() => setRole(r.id)}
          className={`rounded-full px-2.5 py-1 font-semibold transition ${
            role === r.id ? "bg-navy-900 text-white shadow-sm" : "text-navy-700/70 hover:text-navy-900"
          }`}
        >
          {compact ? r.short : r.label}
        </button>
      ))}
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { role, setRole } = useRole();
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const [quick, setQuick] = useState(false);
  const person = ROLES.find((r) => r.id === role)!;
  const groups = navForRole(role);
  const hr = useHR();
  const crm = useCRM();

  useEffect(() => { setMore(false); setQuick(false); }, [pathname]);

  const nav = (
    <div className="flex-1 overflow-y-auto px-3 pb-6">
      {groups.map((g) => (
        <div key={g.title} className="mt-5 first:mt-2">
          <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/35">{g.title}</div>
          {g.items.map((item) => {
            const active = isActive(pathname, item.slug);
            const Icon = item.icon;
            return (
              <Link
                key={item.slug}
                href={"/" + item.slug}
                className={`relative flex items-center gap-3 rounded-lg px-3 py-1.5 text-[13px] transition ${
                  active ? "bg-white/10 font-semibold text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
                }`}
              >
                {active && <span className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-brand-400" />}
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg transition ${active ? TONE[MODULE_TONE[item.slug] ?? "teal"].solid : TONE[MODULE_TONE[item.slug] ?? "teal"].navChip}`}>
                  <Icon size={15} />
                </span>
                {item.labels[role]}
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );

  const resetLink = (
    <button
      onClick={() => { if (confirm("Reset all sample data? Your changes in this browser will be lost.")) { hr?.resetSample(); crm?.reset(); } }}
      className="text-[11px] text-white/35 hover:text-white/70"
    >
      Sample data · Reset
    </button>
  );

  const tabs = MOBILE_TABS[role];
  const moreActive = !tabs.some((t) => isActive(pathname, t.slug));

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-gradient-to-b from-navy-900 to-navy-950 lg:flex">
        <div className="px-5 pb-3 pt-5"><BrandBlock /></div>
        {nav}
        <div className="border-t border-white/10 px-5 py-3">{resetLink}</div>
      </aside>

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-navy-100/70 bg-white/90 backdrop-blur">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
            {/* Logo on phones/tablets */}
            <Link href="/dashboard" className="flex items-center gap-2 lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logo-mark.png" alt="Pinnacle" className="h-8 w-auto" />
            </Link>

            <div className="flex items-center gap-2">
              <span className="hidden text-xs font-medium text-navy-700/60 md:inline">Preview as</span>
              <div className="sm:hidden"><RoleSwitch role={role} setRole={setRole} compact /></div>
              <div className="hidden sm:block"><RoleSwitch role={role} setRole={setRole} /></div>
            </div>

            <div className="ml-auto flex items-center gap-3 sm:gap-4">
              <button className="relative grid h-9 w-9 place-items-center rounded-full text-navy-700 hover:bg-navy-50" aria-label="Notifications">
                <Bell size={19} />
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
              </button>
              <div className="flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-navy-600 text-xs font-bold text-white">
                  {initials(person.person)}
                </div>
                <div className="hidden leading-tight md:block">
                  <div className="text-[13px] font-semibold text-navy-900">{person.person}</div>
                  <div className="text-[11px] text-navy-700/60">{person.label}</div>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:pb-10">{children}</main>
      </div>

      {/* Phone / tablet bottom tab bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-navy-100 bg-white/95 backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map((t) => {
            const item = findNavItem(t.slug);
            if (!item) return null;
            const Icon = item.icon;
            const active = isActive(pathname, t.slug);
            return (
              <Link key={t.slug} href={"/" + t.slug} className="flex flex-col items-center gap-0.5 py-2">
                <span className={`grid h-8 w-12 place-items-center rounded-full transition ${active ? TONE[MODULE_TONE[t.slug] ?? "teal"].chip : "text-navy-700/55"}`}>
                  <Icon size={20} />
                </span>
                <span className={`text-[10.5px] font-semibold ${active ? "text-brand-700" : "text-navy-700/60"}`}>{t.label}</span>
              </Link>
            );
          })}
          <button onClick={() => setMore(true)} className="flex flex-col items-center gap-0.5 py-2">
            <span className={`grid h-8 w-12 place-items-center rounded-full ${moreActive ? "bg-brand-100 text-brand-700" : "text-navy-700/55"}`}>
              <MoreHorizontal size={20} />
            </span>
            <span className={`text-[10.5px] font-semibold ${moreActive ? "text-brand-700" : "text-navy-700/60"}`}>More</span>
          </button>
        </div>
      </nav>

      {/* Phones: round + button for the most common jobs */}
      {!pathname.endsWith("/new") && (
        <button
          onClick={() => setQuick(true)}
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-navy-700 text-white shadow-xl shadow-navy-900/30 active:scale-95 lg:hidden"
          aria-label="Quick actions"
        >
          <Plus size={26} />
        </button>
      )}
      {quick && (
        <div className="fixed inset-0 z-50 flex items-end lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setQuick(false)} />
          <div className="pb-safe relative w-full rounded-t-3xl bg-navy-50 p-4 shadow-2xl">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-navy-200" />
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">What do you want to do?</h3>
              <button onClick={() => setQuick(false)} className="grid h-8 w-8 place-items-center rounded-full text-navy-700 hover:bg-white" aria-label="Close"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {QUICK_ACTIONS[role].map((a) => <ActionTile key={a.label} a={a} row onClick={() => setQuick(false)} />)}
            </div>
          </div>
        </div>
      )}

      {/* "More" sheet with the full menu */}
      {more && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-navy-950/50" onClick={() => setMore(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col bg-gradient-to-b from-navy-900 to-navy-950 shadow-2xl">
            <div className="flex items-center justify-between px-5 pb-2 pt-5">
              <BrandBlock />
              <button className="text-white/60 hover:text-white" onClick={() => setMore(false)} aria-label="Close menu"><X size={20} /></button>
            </div>
            {nav}
            <div className="pb-safe border-t border-white/10 px-5 py-3">{resetLink}</div>
          </aside>
        </div>
      )}
    </div>
  );
}
