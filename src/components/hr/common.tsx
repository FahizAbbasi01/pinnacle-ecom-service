"use client";

import { initials } from "@/lib/format";
import type { ApprovalStep, DayStatus, RequestStage, TrailEntry } from "@/lib/hr-types";
import { STEP_LABEL } from "@/lib/approvals";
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
    pending_sup: ["amber", "With Supervisor"],
    pending_admin: ["amber", "With Admin"],
    pending_sa: ["amber", "With Super Admin"],
    approved: ["green", "Approved"],
    rejected: ["red", "Rejected"],
  } as const;
  const [c, l] = m[stage];
  return <Badge color={c}>{l}</Badge>;
}

/** Small step-by-step view of an approval: ✓ Supervisor · ✓ Admin · … Super Admin */
export function ApprovalTrail({ path, trail, stage, nameOf }: {
  path: ApprovalStep[]; trail: TrailEntry[]; stage: RequestStage; nameOf: (id: string) => string;
}) {
  if (!path.length) return <span className="text-xs text-slate-400">No approval needed</span>;
  return (
    <div className="flex flex-wrap items-center gap-1 text-[11px]">
      {path.map((step, i) => {
        const t = trail.find((x) => x.step === step);
        const current = stage === step;
        const cls = t?.decision === "approved" ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
          : t?.decision === "rejected" ? "bg-rose-50 text-rose-700 ring-rose-100"
          : current ? "bg-amber-50 text-amber-700 ring-amber-200" : "bg-slate-50 text-slate-400 ring-slate-100";
        return (
          <span key={step} className="flex items-center gap-1">
            {i > 0 && <span className="text-slate-300">→</span>}
            <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${cls}`} title={t ? `${nameOf(t.byId)}${t.note ? ` – ${t.note}` : ""}` : undefined}>
              {t?.decision === "approved" ? "✓ " : t?.decision === "rejected" ? "✗ " : current ? "⏳ " : ""}
              {STEP_LABEL[step]}{t ? ` (${nameOf(t.byId).split(" ")[0]})` : ""}
            </span>
          </span>
        );
      })}
    </div>
  );
}
