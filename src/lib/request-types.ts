/**
 * INTERNAL REQUESTS & APPROVALS
 * Staff-to-staff requests (not for clients): an advance, a purchase, a decision,
 * anything that needs someone's OK. Each request has one person holding it at a
 * time, a discussion thread with attachments, and a simple status.
 * Maps to two tables later: requests and request_messages.
 */

export type RequestStatus = "open" | "working" | "discussion" | "resolved" | "closed";

export const REQUEST_STATUS: Record<RequestStatus, { label: string; color: "blue" | "amber" | "navy" | "green" | "gray"; hint: string }> = {
  open: { label: "New", color: "blue", hint: "Not looked at yet" },
  working: { label: "Working in process", color: "amber", hint: "Being worked on" },
  discussion: { label: "Discussion in process", color: "navy", hint: "Being discussed" },
  resolved: { label: "Resolved", color: "green", hint: "Done / approved" },
  closed: { label: "Closed", color: "gray", hint: "Closed without completing" },
};

export const REQUEST_CATEGORIES = [
  "Special Offers & Promotions",
  "Pricing & Commercial Terms",
  "Budget & Expense Approval",
  "Vendor & Partner Deals",
  "Client Proposals & Contracts",
  "Campaign & Marketing Launch",
  "Inventory, Stock & Fulfillment",
  "Operations & Process Change",
  "HR, Leave & Attendance",
  "Urgent Escalation / Clarification",
  "Other",
] as const;

export const isActive = (s: RequestStatus) => s !== "resolved" && s !== "closed";

export interface Attachment {
  name: string;
  type: string;
  size: number;
  /** File contents (sample mode). With the database this becomes a storage link. */
  dataUrl: string;
}

export type MessageKind = "message" | "forward" | "status";

export interface RequestMessage {
  id: string;
  at: string;
  byId: string;
  kind: MessageKind;
  text: string;
  attachments?: Attachment[];
  /** For forwards: who it went to. For status changes: the new status. */
  toId?: string;
  status?: RequestStatus;
}

export interface InternalRequest {
  id: string;
  subject: string;
  /** One of REQUEST_CATEGORIES. */
  category: string;
  details: string;
  createdById: string;
  createdAt: string;
  /** Who it was first sent to. */
  sentToId: string;
  /** Who has the request now (the person who must act). */
  holderId: string;
  status: RequestStatus;
  updatedAt: string;
  attachments: Attachment[];
  messages: RequestMessage[];
  /** Everyone who has been part of it: they can all read the thread. */
  people: string[];
}
