/**
 * Shapes of the records the dashboards read. Each one maps to a database table later
 * (see docs/DATA-LAYER.md), so swapping sample data for Supabase only changes src/lib/data.ts.
 */
import type { Priority } from "./policy";

export type AttendanceStatus = "present" | "late" | "absent" | "leave";

export interface Employee {
  id: string;
  name: string;
  department: "Sales" | "Support" | "Operations" | "Accounts" | "HR" | "Reception";
  designation: string;
}

export interface AttendanceRecord {
  employeeId: string;
  status: AttendanceStatus;
  checkIn?: Date;
  checkOut?: Date;
}

export type LeadSource = "Manual" | "Website" | "Social Media" | "Other";

export interface Lead {
  id: string;
  clientName: string;
  phone: string;
  source: LeadSource;
  agentId: string;
  status: "new" | "contacted" | "follow_up" | "converted" | "lost";
  createdAt: Date;
}

export interface FollowUp {
  id: string;
  leadId: string;
  clientName: string;
  attempt: number; // 1 = 1st contact, 2 = 2nd contact, 3+ = follow-ups
  channel: "Call" | "Chat";
  dueAt: Date;
  agentId: string;
  done: boolean;
}

export interface Ticket {
  id: string;
  customerName: string;
  whatsapp: string;
  type: "Complain" | "Query" | "Request";
  priority: Priority;
  subject: string;
  createdAt: Date;
  assigneeId: string;
  status: "open" | "in_progress" | "resolved";
}

export interface Visitor {
  id: string;
  name: string;
  purpose: string;
  meetToId: string;
  timeIn: Date;
  timeOut?: Date;
}

export type ApprovalKind =
  | "Leave" | "Short Leave" | "Attendance Correction" | "Advance Salary"
  | "Expense" | "High Discount" | "Project Closure" | "HR Letter";

export interface ApprovalRequest {
  id: string;
  kind: ApprovalKind;
  requesterId: string;
  detail: string;
  amount?: number;
  submittedAt: Date;
  /** pending_l1 = waiting for Admin, pending_l2 = forwarded to Super Admin */
  /** pending_l1 / pending_l2 = sample approvals (expenses, discounts…) for Admin / Super Admin; the rest follow the HR approval chain. */
  stage: "pending_l1" | "pending_l2" | "pending_sup" | "pending_admin" | "pending_sa" | "approved" | "rejected";
  /** True when the person looking at the list is the one who must decide now. */
  mine?: boolean;
}

export interface Task {
  id: string;
  title: string;
  assigneeId: string;
  dueAt: Date;
  status: "pending" | "in_progress" | "completed";
}

export interface Project {
  id: string;
  name: string;
  client: string;
  service: string;
  officerId: string;
  deadline: Date;
  progress: number; // 0–100
  status: "on_track" | "at_risk" | "delayed" | "completed";
}

export interface FinanceSummary {
  month: string;
  invoiced: number;
  received: number;
  pendingDues: number;
  expenses: number;
  expenseLimit: number;
  /** Last 6 months, oldest first */
  trend: { month: string; invoiced: number; received: number }[];
}

export interface Notice {
  id: string;
  text: string;
  at: Date;
  kind: "announcement" | "approval" | "assignment";
}
