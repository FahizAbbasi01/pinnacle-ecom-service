/**
 * OPERATIONS (Phase 6)
 * Targets & Tasks, Projects & Tracking, Inventory, and Expenses.
 * Saved in browser localStorage via OpsProvider until the database is connected.
 */
import type { ApprovalStep, RequestStage, TrailEntry } from "./hr-types";
import type { Attachment } from "./request-types";

export type TaskKind = "task" | "target";
export type TaskPriority = "low" | "medium" | "high";
export type TaskStatus = "pending" | "in_progress" | "completed";

export interface TaskUpdate {
  at: string;
  byId: string;
  text: string;
  status?: TaskStatus;
  currentValue?: number;
}

export interface TaskItem {
  id: string;
  kind: TaskKind;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  assigneeId: string;
  department?: string;
  createdById: string;
  createdAt: string;
  dueAt: string; // YYYY-MM-DDTHH:mm
  targetValue?: number;
  currentValue?: number;
  unit?: string;
  updates: TaskUpdate[];
}

export const TASK_STATUS: Record<TaskStatus, { label: string; color: "gray" | "blue" | "green" }> = {
  pending: { label: "Pending", color: "gray" },
  in_progress: { label: "In progress", color: "blue" },
  completed: { label: "Completed", color: "green" },
};

export const TASK_PRIORITY: Record<TaskPriority, { label: string; color: "gray" | "amber" | "red" }> = {
  low: { label: "Low", color: "gray" },
  medium: { label: "Medium", color: "amber" },
  high: { label: "High", color: "red" },
};

export type ProjectStatus = "on_track" | "at_risk" | "delayed" | "pending_closure" | "completed";

export interface ProjectMilestone {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  done: boolean;
  approvedById?: string;
  approvedAt?: string;
}

export interface ProjectUpdate {
  at: string;
  byId: string;
  text: string;
  progress: number;
}

export interface ProjectClosureReq {
  byId: string;
  at: string;
  note: string;
  stage: "pending_sa" | "approved" | "rejected";
  decidedById?: string;
  decidedAt?: string;
  rejectNote?: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  client: string;
  clientId?: string;
  service: string;
  officerId: string;
  teamIds: string[];
  startDate: string; // YYYY-MM-DD
  deadline: string; // YYYY-MM-DD
  progress: number; // 0-100
  status: ProjectStatus;
  description: string;
  createdById: string;
  createdAt: string;
  milestones: ProjectMilestone[];
  updates: ProjectUpdate[];
  closureReq?: ProjectClosureReq;
}

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; color: "green" | "amber" | "red" | "blue" | "gray" }> = {
  on_track: { label: "On track", color: "green" },
  at_risk: { label: "At risk", color: "amber" },
  delayed: { label: "Delayed", color: "red" },
  pending_closure: { label: "Closure pending", color: "blue" },
  completed: { label: "Completed", color: "gray" },
};

export const INVENTORY_CATEGORIES = [
  "Laptops & IT",
  "Office Equipment",
  "Furniture",
  "Networking",
  "Supplies & Stationery",
  "Other",
] as const;

export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];
export type StockApproval = "approved" | "pending_sa" | "rejected";

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  sku: string;
  unit: string;
  totalQty: number;
  minStock: number;
  unitCost: number;
  location: string;
  status: StockApproval;
  addedById: string;
  addedAt: string;
  approvedById?: string;
  approvedAt?: string;
  note?: string;
}

export interface InventoryIssue {
  id: string;
  itemId: string;
  employeeId: string;
  qty: number;
  serialTag: string;
  condition: "New" | "Good" | "Fair";
  issuedAt: string;
  issuedById: string;
  note?: string;
  returnedAt?: string;
  returnedById?: string;
  returnCondition?: "Good" | "Fair" | "Damaged";
}

export interface InventoryLog {
  id: string;
  at: string;
  byId: string;
  itemId: string;
  kind: "stock_in" | "approved" | "rejected" | "issue" | "return" | "adjust";
  qty: number;
  text: string;
}

export const EXPENSE_CATEGORIES = [
  "Utilities",
  "Office Supplies",
  "Travel & Fuel",
  "Equipment & Maintenance",
  "Marketing & Ads",
  "Rent & Bills",
  "Meals & Hospitality",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type ExpenseKind = "office" | "claim";

export interface ExpenseItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  category: ExpenseCategory;
  kind: ExpenseKind;
  amount: number;
  vendor: string;
  notes: string;
  receipt?: Attachment[];
  submittedById: string;
  createdAt: string;
  path: ApprovalStep[];
  stage: RequestStage;
  trail: TrailEntry[];
  paid: boolean;
  paidAt?: string;
  paidById?: string;
}

export interface ExpenseSettings {
  monthlyLimit: number;
  /** Expenses above this amount require Super Admin approval even after Admin. */
  saThreshold: number;
  categoryLimits: Partial<Record<ExpenseCategory, number>>;
}
