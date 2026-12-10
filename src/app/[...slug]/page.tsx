"use client";

import Link from "next/link";
import { use } from "react";
import { Lock, Hammer } from "lucide-react";
import { useRole } from "@/components/role-context";
import { findNavItem, PHASE_NAMES, ROLES } from "@/lib/roles";
import { Card, PageHeader } from "@/components/ui";

/** Placeholder for modules that are planned but not built yet. */
export default function ModulePage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = use(params);
  const { role } = useRole();
  const item = findNavItem(slug.join("/"));

  if (!item) {
    return (
      <Card>
        <div className="py-10 text-center">
          <div className="text-sm font-medium text-slate-800">Page not found</div>
          <Link href="/dashboard" className="mt-2 inline-block text-sm text-brand-600">Back to dashboard</Link>
        </div>
      </Card>
    );
  }

  const label = item.labels[role];
  const roleName = ROLES.find((r) => r.id === role)!.label;

  if (!label) {
    return (
      <Card>
        <div className="flex flex-col items-center py-12 text-center">
          <Lock className="text-slate-300" size={28} />
          <div className="mt-3 text-sm font-medium text-slate-800">The {roleName} panel doesn&apos;t include this module</div>
          <Link href="/dashboard" className="mt-2 text-sm text-brand-600">Back to dashboard</Link>
        </div>
      </Card>
    );
  }

  const Icon = item.icon;
  return (
    <>
      <PageHeader title={label} subtitle={`${roleName} panel`} />
      <Card>
        <div className="flex flex-col items-center py-12 text-center">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <Icon size={22} />
          </div>
          <p className="mt-4 max-w-lg text-sm text-slate-600">{item.summary[role]}</p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
            <Hammer size={12} /> Planned for Phase {item.phase}: {PHASE_NAMES[item.phase]}
          </div>
        </div>
      </Card>
    </>
  );
}
