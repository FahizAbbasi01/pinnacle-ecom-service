/**
 * CRM records (Phase 3). Each interface maps to one database table later.
 * Date-times are stored as local "YYYY-MM-DDTHH:MM" strings.
 */
import type { Priority } from "./policy";
import type { LeadSource } from "./types";

export interface Client {
  id: string;
  name: string; // Customer Name
  phone: string; // Customer Contact #
  whatsapp: string;
  cnic: string;
  city: string;
  address: string;
  businessName: string;
  businessPhone: string;
  businessAddress: string;
  createdAt: string;
  archived: boolean;
}

export type LeadStatus = "new" | "contacted" | "follow_up" | "converted" | "lost";

export const LEAD_STATUS: Record<LeadStatus, { label: string; color: "blue" | "navy" | "amber" | "green" | "gray" }> = {
  new: { label: "New", color: "blue" },
  contacted: { label: "Contacted", color: "navy" },
  follow_up: { label: "Follow-up", color: "amber" },
  converted: { label: "Converted", color: "green" },
  lost: { label: "Lost", color: "gray" },
};

export const LEAD_SOURCES: LeadSource[] = ["Manual", "Website", "Social Media", "Other"];

export interface Lead {
  id: string;
  clientName: string;
  phone: string;
  businessName: string;
  city: string;
  source: LeadSource;
  sourceNote: string; // e.g. "Facebook ad", "Referral from Usman"
  interest: string; // service the client asked about
  /** Free-text detail: what exactly the customer wants, budget, best time to call… */
  interestNote?: string;
  agentId: string;
  status: LeadStatus;
  createdAt: string;
  /** When the next call/chat is due (reminder). */
  nextFollowUpAt?: string;
  /** Set when the lead is converted into a client. */
  clientId?: string;
}

/** One contact attempt: 1st contact, 2nd contact, then follow-ups. */
export interface FollowUpLog {
  id: string;
  leadId: string;
  at: string;
  channel: "Call" | "Chat";
  response: string;
  agentId: string; // "Agent: Auto" = whoever logged it
}

export type TicketType = "Complain" | "Query" | "Request";
export type TicketStatus = "open" | "in_progress" | "resolved" | "closed";

export const TICKET_STATUS: Record<TicketStatus, { label: string; color: "blue" | "amber" | "green" | "gray" }> = {
  open: { label: "Open", color: "blue" },
  in_progress: { label: "In progress", color: "amber" },
  resolved: { label: "Resolved", color: "green" },
  closed: { label: "Closed", color: "gray" },
};

export interface TicketNote {
  at: string;
  byId: string;
  text: string;
}

export interface Ticket {
  id: string;
  customerName: string;
  whatsapp: string;
  phone: string;
  clientId?: string;
  type: TicketType;
  priority: Priority;
  subject: string;
  description: string;
  createdAt: string;
  assigneeId: string;
  /** Who raised the ticket (e.g. reception). They keep seeing it after passing it on. */
  createdById?: string;
  status: TicketStatus;
  resolvedAt?: string;
  notes: TicketNote[];
}

export interface Visitor {
  id: string;
  name: string;
  phone: string;
  cnic: string;
  purpose: string;
  meetToId: string;
  timeIn: string;
  timeOut?: string;
  loggedById: string;
}

export interface CallLog {
  id: string;
  clientName: string;
  phone: string;
  at: string;
  purpose: string;
  type: "Incoming" | "Outgoing";
  extension: string;
  description: string;
  agentId: string;
}

export type ChatChannel = "WhatsApp" | "Web chat" | "Email";

export interface ChatLog {
  id: string;
  clientName: string;
  phone: string;
  at: string;
  purpose: string;
  channel: ChatChannel;
  description: string;
  agentId: string;
}

export type AutoAssign = { enabled: boolean; agentIds: string[]; nextIndex: number };
