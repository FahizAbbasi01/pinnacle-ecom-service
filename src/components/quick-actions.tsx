"use client";

/**
 * "What do you want to do?" – big, colourful buttons for the most common jobs of each role.
 * Each one opens the right page with its form already open (via ?new=1 and similar).
 */
import Link from "next/link";
import { useEffect } from "react";
import type { LucideIcon } from "lucide-react";
import {
  LogIn, CalendarPlus, Target, PhoneCall, MessageSquareWarning, Wrench, DoorOpen, UserPlus, CheckCheck, Contact, CalendarCheck,
} from "lucide-react";
import type { Role } from "@/lib/roles";
import { TONE, type Tone } from "@/lib/module-meta";
import { useRole } from "./role-context";

type Action = { label: string; hint: string; href: string; icon: LucideIcon; tone: Tone };

export const QUICK_ACTIONS: Record<Role, Action[]> = {
  employee: [
    { label: "Check in / out", hint: "Mark your attendance", href: "/hrm/attendance", icon: LogIn, tone: "emerald" },
    { label: "Apply for leave", hint: "Casual, sick or short", href: "/hrm/attendance?leave=1", icon: CalendarPlus, tone: "sky" },
    { label: "Add a lead", hint: "A new possible customer", href: "/crm/leads?new=1", icon: Target, tone: "violet" },
    { label: "Log a call", hint: "After talking to a client", href: "/crm/calls-chats?new=1", icon: PhoneCall, tone: "teal" },
    { label: "My complaints", hint: "Fix the red ones first", href: "/crm/complaints", icon: MessageSquareWarning, tone: "rose" },
    { label: "Fix my attendance", hint: "Forgot to check in/out", href: "/hrm/attendance?fix=1", icon: Wrench, tone: "amber" },
  ],
  admin: [
    { label: "Add a lead", hint: "A new possible customer", href: "/crm/leads?new=1", icon: Target, tone: "violet" },
    { label: "New complaint", hint: "Complaint, query or request", href: "/crm/complaints?new=1", icon: MessageSquareWarning, tone: "rose" },
    { label: "Visitor IN", hint: "Someone arrived at office", href: "/crm/visitors?new=1", icon: DoorOpen, tone: "amber" },
    { label: "Log a call", hint: "After talking to a client", href: "/crm/calls-chats?new=1", icon: PhoneCall, tone: "teal" },
    { label: "Leave requests", hint: "Approve or reject", href: "/hrm/attendance?tab=leaves", icon: CheckCheck, tone: "emerald" },
    { label: "Add employee", hint: "New staff member", href: "/hrm/employees/new", icon: UserPlus, tone: "blue" },
  ],
  superadmin: [
    { label: "Leave requests", hint: "Final approvals", href: "/hrm/attendance?tab=leaves", icon: CheckCheck, tone: "emerald" },
    { label: "Late complaints", hint: "Past their deadline", href: "/crm/complaints?view=overdue", icon: MessageSquareWarning, tone: "rose" },
    { label: "Today's attendance", hint: "Who is in, who is late", href: "/hrm/attendance", icon: CalendarCheck, tone: "teal" },
    { label: "Add a lead", hint: "A new possible customer", href: "/crm/leads?new=1", icon: Target, tone: "violet" },
    { label: "Add client", hint: "New customer profile", href: "/crm/clients?new=1", icon: Contact, tone: "sky" },
    { label: "Add employee", hint: "New staff member", href: "/hrm/employees/new", icon: UserPlus, tone: "blue" },
  ],
};

export function ActionTile({ a, onClick, row = false }: { a: Action; onClick?: () => void; row?: boolean }) {
  const t = TONE[a.tone];
  const Icon = a.icon;
  return (
    <Link
      href={a.href}
      onClick={(e) => {
        onClick?.();
        // Already on that page? Open the form without reloading.
        const url = new URL(a.href, window.location.origin);
        if (url.pathname === window.location.pathname && url.search) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent("pinnacle:query", { detail: url.search }));
        }
      }}
      className={`group flex gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-navy-100/80 transition hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] sm:p-4 ${row ? "items-center" : "flex-col items-start gap-2.5"}`}
    >
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl shadow-sm ${t.solid}`}><Icon size={21} /></span>
      <span className="min-w-0">
        <span className="block text-[14px] font-bold leading-tight text-navy-900">{a.label}</span>
        <span className="block text-xs text-navy-700/55">{a.hint}</span>
      </span>
    </Link>
  );
}

export function QuickActions() {
  const { role } = useRole();
  return (
    <section className="mb-5">
      <h2 className="mb-2.5 text-sm font-bold text-navy-900">What do you want to do?</h2>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 xl:grid-cols-6">
        {QUICK_ACTIONS[role].map((a) => <ActionTile key={a.label} a={a} />)}
      </div>
    </section>
  );
}

/**
 * Reads a flag such as ?new=1 from the address once, calls `fn` with its value, then cleans the address.
 * Used by pages so a quick-action button can open their form directly.
 */
export function useQueryAction(name: string, fn: (value: string) => void) {
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const v = p.get(name);
    if (v !== null) {
      fn(v);
      p.delete(name);
      const rest = p.toString();
      window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
    }
    const onEvent = (e: Event) => {
      const value = new URLSearchParams((e as CustomEvent<string>).detail).get(name);
      if (value !== null) fn(value);
    };
    window.addEventListener("pinnacle:query", onEvent);
    return () => window.removeEventListener("pinnacle:query", onEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
