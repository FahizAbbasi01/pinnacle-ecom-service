"use client";

import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Inbox, Lightbulb, X } from "lucide-react";
import { MODULE_HELP, MODULE_TONE, TONE, type Tone } from "@/lib/module-meta";
import { findNavItem } from "@/lib/roles";
import { useRole } from "./role-context";

/** The module (sidebar item) the current page belongs to, e.g. "crm/leads" for /crm/leads/L1001. */
function useModuleSlug() {
  const path = usePathname().replace(/^\//, "");
  return Object.keys(MODULE_TONE).filter((k) => path === k || path.startsWith(k + "/")).sort((a, b) => b.length - a.length)[0];
}

/** One-line tip that explains the page in plain words. Closing it hides it on this device. */
function HelpTip({ slug }: { slug: string }) {
  const { role } = useRole();
  const help = MODULE_HELP[slug];
  const text = help?.[role] ?? help?.all;
  const key = `pinnacle.tip.${slug}.${role}`;
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try { setHidden(localStorage.getItem(key) === "1"); } catch { setHidden(false); }
  }, [key]);
  if (!text || hidden) return null;
  const tone = TONE[MODULE_TONE[slug] ?? "teal"];
  return (
    <div className={`mb-5 flex items-start gap-3 rounded-2xl px-4 py-3 ring-1 ${tone.soft} ${tone.ring}`}>
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${tone.solid}`}><Lightbulb size={14} /></span>
      <p className={`flex-1 pt-1 text-[13px] font-medium ${tone.text}`}>{text}</p>
      <button
        onClick={() => { setHidden(true); try { localStorage.setItem(key, "1"); } catch {} }}
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${tone.text} hover:bg-white/60`}
        aria-label="Hide tip"
      ><X size={14} /></button>
    </div>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  const slug = useModuleSlug();
  const item = slug ? findNavItem(slug) : undefined;
  const Icon = item?.icon;
  const tone = TONE[(slug && MODULE_TONE[slug]) || "teal"];
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5 print:hidden">
        <div className="flex min-w-0 items-center gap-3">
          {Icon && (
            <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl shadow-sm ${tone.solid}`}>
              <Icon size={22} />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-navy-900 sm:text-2xl">{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm text-navy-700/60">{subtitle}</p>}
          </div>
        </div>
        {right && <div className="print:hidden">{right}</div>}
      </div>
      {slug && <div className="print:hidden"><HelpTip slug={slug} /></div>}
    </>
  );
}

/** Navy-to-teal banner used at the top of each dashboard. */
export function Hero({ title, subtitle, right, children }: {
  title: string; subtitle?: string; right?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <div className="relative mb-5 overflow-hidden rounded-2xl bg-gradient-to-br from-navy-900 via-navy-700 to-brand-600 px-5 py-5 text-white shadow-lg shadow-navy-900/10 sm:mb-6 sm:px-7 sm:py-6">
      {/* decorative rings echoing the logo */}
      <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full border-[18px] border-white/5" />
      <div className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full border-[14px] border-brand-300/10" />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-white/70">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children && <div className="relative mt-5">{children}</div>}
    </div>
  );
}

/** Small figure inside the Hero banner. */
export function HeroStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/10 backdrop-blur-sm">
      <div className="text-[11px] font-medium text-white/65">{label}</div>
      <div className="tabular text-lg font-bold sm:text-xl">{value}</div>
      {hint && <div className="text-[11px] text-brand-200">{hint}</div>}
    </div>
  );
}

export function Card({
  title, action, children, className = "", bodyClass = "p-4 sm:p-5",
}: {
  title?: string;
  action?: { label: string; href: string } | { label: string; onClick: () => void };
  children: React.ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={`min-w-0 rounded-2xl border border-navy-100/70 bg-white shadow-[0_1px_2px_rgba(10,36,71,0.04),0_4px_16px_-8px_rgba(10,36,71,0.08)] ${className}`}>
      {title && (
        <div className="flex items-center justify-between border-b border-navy-50 px-4 py-3 sm:px-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-navy-900">
            <span className="h-3.5 w-1 rounded-full bg-brand-500" />
            {title}
          </h2>
          {action && ("href" in action ? (
            <Link href={action.href} className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-brand-600 hover:bg-brand-50 print:hidden">
              {action.label} <ArrowRight size={12} />
            </Link>
          ) : (
            <button type="button" onClick={action.onClick} className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-brand-600 hover:bg-brand-50 print:hidden">
              + {action.label}
            </button>
          ))}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function Stat({
  label, value, hint, icon: Icon, tone = "default", color,
}: {
  label: string;
  value: string;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "good" | "warn" | "bad";
  /** Icon colour; by default it follows the tone. */
  color?: Tone;
}) {
  const chip = TONE[color ?? ({ default: "teal", good: "emerald", warn: "amber", bad: "rose" } as const)[tone]].chip;
  const hintTone = { default: "text-navy-700/60", good: "text-emerald-600", warn: "text-amber-600", bad: "text-rose-600" }[tone];
  return (
    <div className="min-w-0 rounded-2xl border border-navy-100/70 bg-white p-4 shadow-[0_1px_2px_rgba(10,36,71,0.04)]">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-navy-700/65">{label}</span>
        {Icon && (
          <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${chip}`}>
            <Icon size={17} />
          </span>
        )}
      </div>
      <div className="tabular mt-1 text-2xl font-bold text-navy-900">{value}</div>
      {hint && <div className={`mt-0.5 text-xs font-medium ${hintTone}`}>{hint}</div>}
    </div>
  );
}

const BADGE = {
  gray: "bg-slate-100 text-slate-600",
  green: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100",
  amber: "bg-amber-50 text-amber-700 ring-1 ring-amber-100",
  red: "bg-rose-50 text-rose-700 ring-1 ring-rose-100",
  blue: "bg-sky-50 text-sky-700 ring-1 ring-sky-100",
  brand: "bg-brand-50 text-brand-700 ring-1 ring-brand-100",
  navy: "bg-navy-50 text-navy-700 ring-1 ring-navy-100",
} as const;

export function Badge({ children, color = "gray" }: { children: React.ReactNode; color?: keyof typeof BADGE }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[color]}`}>
      {children}
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-navy-700/50">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-navy-50 text-navy-700/40"><Inbox size={20} /></span>
      {children}
    </div>
  );
}

/** Horizontal bars, one per row, value labelled at the end. */
export function BarList({ rows, format = (n: number) => String(n) }: {
  rows: { label: string; value: number; sub?: string }[];
  format?: (n: number) => string;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex items-baseline justify-between text-[13px]">
            <span className="text-navy-800">{r.label}</span>
            <span className="tabular font-semibold text-navy-900">
              {format(r.value)}
              {r.sub && <span className="ml-1.5 text-xs font-normal text-navy-700/50">{r.sub}</span>}
            </span>
          </div>
          <div className="h-2 rounded-full bg-navy-50">
            <div className="h-2 rounded-full bg-gradient-to-r from-navy-600 to-brand-500" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Progress({ value, tone = "brand" }: { value: number; tone?: "brand" | "amber" | "red" | "green" }) {
  const c = { brand: "bg-gradient-to-r from-navy-600 to-brand-500", amber: "bg-amber-500", red: "bg-rose-500", green: "bg-emerald-500" }[tone];
  return (
    <div className="h-1.5 w-full rounded-full bg-navy-50">
      <div className={`h-1.5 rounded-full ${c}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}
