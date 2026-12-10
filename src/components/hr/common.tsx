"use client";

import { initials } from "@/lib/format";
import type { DayStatus, RequestStage } from "@/lib/hr-types";
import { ROLES, type Role } from "@/lib/roles";
import { Badge } from "../ui";

export function Avatar({ name, src, size = 36 }: { name: string; src?: string; size?: number }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <div
      className="grid shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-700"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </div>
  );
}

export const STATUS_META: Record<DayStatus, { label: string; color: "green" | "amber" | "red" | "blue" | "gray" | "brand"; cell: string }> = {
  present: { label: "Present", color: "green", cell: "bg-emerald-500 text-white" },
  late: { label: "Late", color: "amber", cell: "bg-amber-400 text-white" },
  absent: { label: "Absent", color: "red", cell: "bg-rose-500 text-white" },
  leave: { label: "On leave", color: "blue", cell: "bg-sky-400 text-white" },
  holiday: { label: "Holiday", color: "brand", cell: "bg-brand-100 text-brand-700" },
  off: { label: "Off", color: "gray", cell: "bg-slate-100 text-slate-400" },
  upcoming: { label: "—", color: "gray", cell: "bg-white text-slate-400 border border-slate-200" },
};

export function StatusBadge({ status, today }: { status: DayStatus; today?: boolean }) {
  const m = STATUS_META[status];
  if (status === "absent" && today) return <Badge color="gray">Not checked in</Badge>;
  return <Badge color={m.color}>{m.label}</Badge>;
}

export function StageBadge({ stage }: { stage: RequestStage }) {
  const m = {
    pending_l1: ["amber", "Pending"],
    pending_l2: ["amber", "With Super Admin"],
    approved: ["green", "Approved"],
    rejected: ["red", "Rejected"],
  } as const;
  const [c, l] = m[stage];
  return <Badge color={c}>{l}</Badge>;
}

/** Who is acting, for "approved by" / "edited by" notes. */
export function actorName(role: Role) {
  return ROLES.find((r) => r.id === role)!.person;
}

/** Can this role act on a request at this stage? Admin = level 1, Super Admin = any pending. */
export function canDecide(role: Role, stage: RequestStage) {
  if (role === "superadmin") return stage === "pending_l1" || stage === "pending_l2";
  if (role === "admin") return stage === "pending_l1";
  return false;
}
