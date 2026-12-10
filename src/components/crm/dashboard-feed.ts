/** Converts CRM store records into the shapes the dashboards use. */
import type { FollowUp, Lead, Ticket, Visitor } from "@/lib/types";
import { parseDt } from "@/lib/dates";
import type { CRM } from "./common";

export function crmLeads(crm: CRM): Lead[] {
  return crm.leads.map((l) => ({
    id: l.id, clientName: l.businessName || l.clientName, phone: l.phone, source: l.source, agentId: l.agentId, status: l.status, createdAt: parseDt(l.createdAt),
  }));
}

/** Today's follow-ups: contacts already logged today (done) plus scheduled reminders still due today. */
export function crmFollowUpsToday(crm: CRM): FollowUp[] {
  const out: FollowUp[] = [];
  for (const l of crm.leads) {
    const logs = crm.followUpsOf(l.id);
    logs.forEach((f, i) => {
      if (f.at.startsWith(crm.today)) out.push({ id: f.id, leadId: l.id, clientName: l.businessName || l.clientName, attempt: i + 1, channel: f.channel, dueAt: parseDt(f.at), agentId: f.agentId, done: true });
    });
    if (l.nextFollowUpAt?.startsWith(crm.today) && l.status !== "converted" && l.status !== "lost") {
      out.push({ id: `next-${l.id}`, leadId: l.id, clientName: l.businessName || l.clientName, attempt: logs.length + 1, channel: "Call", dueAt: parseDt(l.nextFollowUpAt), agentId: l.agentId, done: false });
    }
  }
  return out.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
}

export function crmOpenTickets(crm: CRM): Ticket[] {
  return crm.tickets
    .filter((t) => t.status === "open" || t.status === "in_progress")
    .map((t) => ({
      id: t.id, customerName: t.customerName, whatsapp: t.whatsapp, type: t.type, priority: t.priority, subject: t.subject,
      createdAt: parseDt(t.createdAt), assigneeId: t.assigneeId, status: t.status as Ticket["status"],
    }));
}

export function crmVisitorsToday(crm: CRM): Visitor[] {
  return crm.visitors
    .filter((v) => v.timeIn.startsWith(crm.today))
    .sort((a, b) => a.timeIn.localeCompare(b.timeIn))
    .map((v) => ({ id: v.id, name: v.name, purpose: v.purpose, meetToId: v.meetToId, timeIn: parseDt(v.timeIn), timeOut: v.timeOut ? parseDt(v.timeOut) : undefined }));
}
