"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, Eye, LogOut, MoreHorizontal, Plus, Printer, X, CheckCheck } from "lucide-react";
import { ActionTile, visibleActions } from "./quick-actions";
import { MOBILE_TABS, findNavItem, navFor } from "@/lib/roles";
import { initials } from "@/lib/format";
import { useRole } from "./role-context";
import { useHR } from "./hr-store";
import { useCRM } from "./crm-store";
import { useRequests } from "./requests-store";
import { useBilling } from "./billing-store";
import { usePayroll } from "./payroll-store";
import { useOffice } from "./office-store";
import { useOps } from "./ops-store";
import { LoginPage } from "./login";
import { MODULE_TONE, TONE } from "@/lib/module-meta";
import { fmtDt } from "@/lib/dates";

function isActive(pathname: string, slug: string) {
  const href = "/" + slug;
  return pathname === href || pathname.startsWith(href + "/") || (slug === "dashboard" && pathname === "/");
}

function BrandBlock() {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white p-1.5 shadow-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo-mark.svg" alt="Pinnacle Ecom Service" className="h-full w-auto" />
      </div>
      <div className="leading-tight">
        <div className="text-[13px] font-bold tracking-wide text-white">PINNACLE ECOM</div>
        <div className="text-[10px] font-medium uppercase tracking-wider text-brand-200">Office · CRM &amp; HRM</div>
      </div>
    </div>
  );
}

/** Bell with the person's notifications. */
function NotificationBell() {
  const { me, role } = useRole();
  const office = useOffice();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const mine = (office?.notifications ?? []).filter((n) => n.to === me || n.to === `role:${role}` || n.to === "all");
  const unread = mine.filter((n) => !n.readBy.includes(me));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)} className="relative grid h-10 w-10 place-items-center rounded-full text-navy-700 hover:bg-navy-50" aria-label={`Notifications${unread.length ? ` (${unread.length} new)` : ""}`}>
        <Bell size={20} />
        {unread.length > 0 && (
          <span className="absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unread.length > 9 ? "9+" : unread.length}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-3 top-16 z-50 max-h-[70vh] overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-navy-100 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between border-b border-navy-50 px-4 py-3">
            <div className="text-sm font-bold text-navy-900">Notifications</div>
            {unread.length > 0 && (
              <button className="flex items-center gap-1 text-xs font-semibold text-brand-600" onClick={() => office?.markRead(unread.map((n) => n.id), me)}>
                <CheckCheck size={13} /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {mine.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-navy-700/50">No notifications yet</div>
            ) : mine.slice(0, 40).map((n) => {
              const isNew = !n.readBy.includes(me);
              return (
                <button key={n.id} onClick={() => { office?.markRead([n.id], me); setOpen(false); router.push(n.href); }}
                  className={`flex w-full gap-3 border-b border-navy-50 px-4 py-3 text-left last:border-0 hover:bg-navy-50/60 ${isNew ? "bg-brand-50/50" : ""}`}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${isNew ? "bg-brand-500" : "bg-transparent"}`} />
                  <span className="min-w-0">
                    <span className={`block text-[13px] ${isNew ? "font-semibold text-navy-900" : "text-navy-800"}`}>{n.text}</span>
                    <span className="text-xs text-navy-700/50">{fmtDt(n.at, today)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { me, profile, logout, viewingAs, isOwner, sessionId } = useRole();
  const hr = useHR();
  const [open, setOpen] = useState(false);
  const name = hr?.nameOf(me) ?? "";
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="flex items-center gap-2.5 rounded-full p-0.5 pr-1 hover:bg-navy-50 md:pr-3">
        <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-navy-600 text-xs font-bold text-white">{initials(name || "?")}</div>
        <div className="hidden text-left leading-tight md:block">
          <div className="text-[13px] font-semibold text-navy-900">{name}</div>
          <div className="text-[11px] text-navy-700/60">{profile?.name}</div>
        </div>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-12 z-50 w-60 rounded-2xl bg-white p-2 shadow-2xl ring-1 ring-navy-100">
            <div className="px-3 py-2">
              <div className="text-sm font-bold text-navy-900">{hr?.nameOf(sessionId ?? "")}</div>
              <div className="text-xs text-navy-700/60">{isOwner ? "Super Admin" : profile?.name}{viewingAs ? ` · viewing as ${name}` : ""}</div>
            </div>
            <Link href="/hrm/employees" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2 text-[13px] font-medium text-navy-800 hover:bg-navy-50">My profile</Link>
            <button onClick={logout} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] font-semibold text-rose-600 hover:bg-rose-50">
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Super Admin only: see the app exactly as one employee sees it. */
function ViewAsPicker() {
  const { isOwner, viewingAs, viewAs, accounts, profiles, sessionId } = useRole();
  const hr = useHR();
  if (!isOwner || !hr) return null;
  const people = hr.employees.filter((e) => accounts[e.id] && e.id !== sessionId && !accounts[e.id].suspended);
  return (
    <label className="flex items-center gap-2 rounded-full bg-navy-50 py-1 pl-3 pr-1 text-xs ring-1 ring-navy-100">
      <Eye size={14} className="text-navy-700/60" />
      <span className="hidden font-semibold text-navy-700/70 sm:inline">View as</span>
      <select value={viewingAs ?? ""} onChange={(e) => viewAs(e.target.value || null)}
        className="max-w-[9.5rem] rounded-full bg-white px-2 py-1 text-xs font-semibold text-navy-900 ring-1 ring-navy-100 focus:outline-none sm:max-w-[14rem]">
        <option value="">Myself (Super Admin)</option>
        {people.map((e) => (
          <option key={e.id} value={e.id}>{e.name} – {profiles.find((p) => p.id === accounts[e.id].profileId)?.name}</option>
        ))}
      </select>
    </label>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const r = useRole();
  const { role, perm, can, ready, sessionId, viewingAs, viewAs, me } = r;
  const pathname = usePathname();
  /** Quotations, invoices, receipts, salary slips and HR letters print with their own letterhead. */
  const ownLetterhead = /^\/(crm\/invoices\/(?!new)[^/]+|hrm\/payroll\/slip|hrm\/letters\/(?!new)[^/]+)/.test(pathname);
  const [more, setMore] = useState(false);
  const [quick, setQuick] = useState(false);
  const hr = useHR();
  const crm = useCRM();
  const office = useOffice();
  const requests = useRequests();
  const billing = useBilling();
  const payroll = usePayroll();
  const ops = useOps();

  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setSaveProblem((e as CustomEvent<string>).detail);
    window.addEventListener("pinnacle:save-problem", on);
    return () => window.removeEventListener("pinnacle:save-problem", on);
  }, []);
  useEffect(() => { setMore(false); setQuick(false); }, [pathname]);

  if (!ready) {
    return <div className="grid min-h-screen place-items-center bg-navy-950">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-mark.svg" alt="" className="h-16 w-auto animate-pulse rounded-2xl bg-white p-2" />
    </div>;
  }
  // The emailed reset page works without signing in.
  if (pathname === "/reset") return <>{children}</>;
  if (!sessionId) return <LoginPage />;

  const groups = navFor(role, perm);
  const currentSlug = groups.flatMap((g) => g.items).filter((i) => isActive(pathname, i.slug)).sort((a, b) => b.slug.length - a.slug.length)[0];
  const pageTitle = currentSlug?.label ?? "Dashboard";
  const printedBy = hr?.nameOf(sessionId) ?? "";

  const nav = (
    <div className="flex-1 overflow-y-auto px-3 pb-6">
      {groups.map((g) => (
        <div key={g.title} className="mt-5 first:mt-2">
          <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/35">{g.title}</div>
          {g.items.map((item) => {
            const active = isActive(pathname, item.slug);
            const Icon = item.icon;
            const tone = TONE[MODULE_TONE[item.slug] ?? "teal"];
            return (
              <Link
                key={item.slug}
                href={"/" + item.slug}
                className={`relative flex items-center gap-3 rounded-lg px-3 py-1.5 text-[13px] transition ${
                  active ? "bg-white/10 font-semibold text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
                }`}
              >
                {active && <span className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-brand-400" />}
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg transition ${active ? tone.solid : tone.navChip}`}>
                  <Icon size={15} />
                </span>
                {item.label}
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );

  // Sample mode only: on the live portal (database connected) the Reset link is removed.
  const resetLink = !r.remoteMode ? (
    <button
      onClick={() => {
        const msg = r.remoteMode
          ? "Reset all portal data in Supabase back to sample data? Changes will be overwritten."
          : "Reset all sample data? Your changes in this browser will be lost.";
        if (confirm(msg)) { hr?.resetSample(); crm?.reset(); office?.reset(); requests?.reset(); billing?.reset(); payroll?.reset(); ops?.reset(); }
      }}
      className="text-[11px] text-white/35 hover:text-white/70"
    >
      {r.remoteMode ? "Database · Reset sample" : "Sample data · Reset"}
    </button>
  ) : null;

  const tabs = MOBILE_TABS[role].filter((t) => t.slug === "dashboard" || can(t.slug));
  const moreActive = !tabs.some((t) => isActive(pathname, t.slug));
  const actions = visibleActions(role, can, perm);

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-gradient-to-b from-navy-900 to-navy-950 lg:flex print:!hidden">
        <div className="px-5 pb-3 pt-5"><BrandBlock /></div>
        {nav}
        {resetLink && <div className="border-t border-white/10 px-5 py-3">{resetLink}</div>}
      </aside>

      <div className="lg:pl-64 print:!pl-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-navy-100/70 bg-white/90 backdrop-blur print:hidden">
          <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-6">
            <Link href="/dashboard" className="flex shrink-0 items-center lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/logo-mark.svg" alt="Pinnacle" className="h-10 w-auto" />
            </Link>
            <ViewAsPicker />
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <button onClick={() => window.print()} className="flex h-10 items-center gap-1.5 rounded-full px-2.5 text-navy-700 hover:bg-navy-50 sm:px-3" aria-label="Print this page">
                <Printer size={19} /><span className="hidden text-[13px] font-semibold sm:inline">Print</span>
              </button>
              <NotificationBell />
              <UserMenu />
            </div>
          </div>
          {viewingAs && (
            <div className="flex items-center justify-center gap-3 bg-amber-100 px-4 py-1.5 text-xs font-semibold text-amber-900">
              <Eye size={13} /> You are seeing the portal as {hr?.nameOf(me)} ({r.profile?.name}).
              <button className="rounded-full bg-amber-900 px-2.5 py-0.5 text-white" onClick={() => viewAs(null)}>Back to my view</button>
            </div>
          )}
        </header>

        {/* Printed page header (only on paper / PDF). Documents with their own letterhead skip it. */}
        <div className={`hidden ${ownLetterhead ? "" : "print:flex"} print:mb-4 print:items-center print:gap-4 print:border-b-2 print:border-navy-900 print:pb-3`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-full.svg" alt="Pinnacle Ecom Service" className="h-16 w-auto" />
          <div className="flex-1">
            <div className="text-lg font-bold text-navy-900">{pageTitle}</div>
            <div className="text-xs text-navy-700">Pinnacle Ecom Service SMC Pvt. Ltd · Office Portal</div>
          </div>
          <div className="text-right text-[10px] text-navy-700">
            Printed {new Date().toLocaleString("en-PK", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}<br />by {printedBy}
          </div>
        </div>

        {saveProblem && (
          <div role="alert" className="fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-lg items-start gap-3 rounded-xl bg-rose-600 px-4 py-3 text-sm font-medium text-white shadow-2xl print:hidden">
            <span className="flex-1">{saveProblem}</span>
            <button type="button" onClick={() => setSaveProblem(null)} className="font-bold opacity-80 hover:opacity-100" aria-label="Close">✕</button>
          </div>
        )}
        <main className="mx-auto max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:pb-10 print:max-w-none print:p-0">{children}</main>
      </div>

      {/* Phone / tablet bottom tab bar */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-navy-100 bg-white/95 backdrop-blur lg:hidden print:hidden">
        <div className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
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
      {!pathname.endsWith("/new") && actions.length > 0 && (
        <button
          onClick={() => setQuick(true)}
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-navy-700 text-white shadow-xl shadow-navy-900/30 active:scale-95 lg:hidden print:hidden"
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
              {actions.map((a) => <ActionTile key={a.label} a={a} row onClick={() => setQuick(false)} />)}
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
            {resetLink && <div className="pb-safe border-t border-white/10 px-5 py-3">{resetLink}</div>}
          </aside>
        </div>
      )}
    </div>
  );
}

