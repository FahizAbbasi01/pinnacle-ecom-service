/** Which records an Employee may see ("assigned & own work only"). */
import type { CRM } from "./common";
import { getProjects } from "@/lib/data";

export function myClientIds(crm: CRM, me: string): Set<string> {
  const ids = new Set<string>();
  const byBusiness = (b: string) => crm.clients.find((c) => c.businessName.toLowerCase() === b.toLowerCase())?.id;
  for (const l of crm.leads) {
    if (l.agentId !== me) continue;
    const id = l.clientId ?? byBusiness(l.businessName);
    if (id) ids.add(id);
  }
  for (const t of crm.tickets) if (t.assigneeId === me && t.clientId) ids.add(t.clientId);
  for (const p of getProjects(crm.now)) if (p.officerId === me) { const id = byBusiness(p.client); if (id) ids.add(id); }
  return ids;
}

/** Client ids this person may see, or null for all clients. */
export function visibleClientIds(
  crm: CRM,
  a: { me: string; scope: (slug: string) => "own" | "dept" | "all"; employees: { id: string; department: string }[]; myDept?: string },
): Set<string> | null {
  const s = a.scope("crm/clients");
  if (s === "all") return null;
  const people = s === "own" ? [a.me] : a.employees.filter((e) => e.department === a.myDept).map((e) => e.id).concat(a.me);
  const ids = new Set<string>();
  for (const p of people) myClientIds(crm, p).forEach((id) => ids.add(id));
  return ids;
}
