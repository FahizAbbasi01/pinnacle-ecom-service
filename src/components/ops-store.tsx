"use client";

/**
 * OPERATIONS STORE (Phase 6 – sample mode)
 * Targets & Tasks, Projects & Tracking, Inventory, and Expenses.
 * Saved in this browser (localStorage) until the database is connected.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type {
  ExpenseItem, ExpenseSettings, InventoryIssue, InventoryItem, InventoryLog,
  ProjectItem, ProjectMilestone, ProjectStatus, TaskItem, TaskStatus,
} from "@/lib/ops-types";
import { seedExpenses, seedInventory, seedProjects, seedTasks } from "@/lib/ops-seed";
import type { ApprovalStep, RequestStage } from "@/lib/hr-types";
import type { Role } from "@/lib/roles";
import { dt, ymd } from "@/lib/dates";
import { pkr } from "@/lib/format";
import { useRole } from "./role-context";
import { useOffice } from "./office-store";
import { isFresh, moveToTrash, restoreFromTrash, type TrashItem } from "@/lib/trash";
import { loadStoreState, persistStoreState, resetStoreState, subscribeStoreState } from "@/lib/remote-store";

const KEY = "pinnacle.ops.v1";

type State = {
  tasks: TaskItem[];
  projects: ProjectItem[];
  inventory: InventoryItem[];
  issues: InventoryIssue[];
  inventoryLogs: InventoryLog[];
  expenses: ExpenseItem[];
  expenseSettings: ExpenseSettings;
  seq: number;
  /** Deleted records (kept for a few days). Only the Super Admin receives this list. */
  trash?: TrashItem[];
};

function fresh(now: Date): State {
  const inv = seedInventory(now);
  const exp = seedExpenses(now);
  return {
    tasks: seedTasks(now),
    projects: seedProjects(now),
    inventory: inv.items,
    issues: inv.issues,
    inventoryLogs: inv.logs,
    expenses: exp.expenses,
    expenseSettings: exp.settings,
    seq: 200,
  };
}

type NewTask = Omit<TaskItem, "id" | "createdAt" | "updates" | "status"> & { status?: TaskStatus };
type NewProject = Omit<ProjectItem, "id" | "createdAt" | "updates" | "progress" | "status" | "milestones"> & { milestones?: Omit<ProjectMilestone, "id" | "done">[] };
type NewInventory = Omit<InventoryItem, "id" | "addedAt" | "status" | "approvedById" | "approvedAt">;
type NewExpense = Omit<ExpenseItem, "id" | "createdAt" | "path" | "stage" | "trail" | "paid">;

type Ctx = State & {
  today: string;
  now: Date;
  // Tasks
  addTask: (t: NewTask) => string;
  updateTask: (id: string, patch: Partial<TaskItem>) => void;
  addTaskUpdate: (id: string, byId: string, text: string, status?: TaskStatus, currentValue?: number) => void;
  deleteTask: (id: string, by?: string) => void;
  deleteProject: (id: string, by?: string) => void;
  deleteExpense: (id: string, by?: string) => void;
  deleteInventoryItem: (id: string, by?: string) => void;
  trashItems: TrashItem[];
  restoreTrash: (trashId: string) => void;
  purgeTrash: (trashId: string | "all") => void;
  // Projects
  project: (id: string) => ProjectItem | undefined;
  addProject: (p: NewProject) => string;
  updateProject: (id: string, patch: Partial<ProjectItem>) => void;
  toggleMilestone: (projectId: string, milestoneId: string, byId: string) => void;
  approveMilestone: (projectId: string, milestoneId: string, byId: string) => void;
  addMilestone: (projectId: string, title: string, dueDate: string) => void;
  addProjectUpdate: (projectId: string, byId: string, text: string, progress: number, status?: ProjectStatus) => void;
  requestProjectClosure: (projectId: string, byId: string, note: string, autoApprove: boolean) => void;
  decideProjectClosure: (projectId: string, approve: boolean, byId: string, rejectNote?: string) => void;
  // Inventory
  availableQty: (itemId: string) => number;
  addInventoryItem: (item: NewInventory, autoApprove: boolean) => string;
  addStock: (itemId: string, qty: number, byId: string, note?: string) => void;
  decideInventoryItem: (itemId: string, approve: boolean, byId: string) => void;
  issueItem: (issue: Omit<InventoryIssue, "id" | "issuedAt">) => string;
  returnItem: (issueId: string, byId: string, condition: "Good" | "Fair" | "Damaged") => void;
  // Expenses
  addExpense: (exp: NewExpense, submitterPanel: Role) => string;
  decideExpense: (id: string, decision: "approved" | "rejected", byId: string, note?: string) => void;
  markExpensePaid: (id: string, byId: string) => void;
  saveExpenseSettings: (s: ExpenseSettings) => void;
  reset: () => void;
};

const OpsContext = createContext<Ctx | null>(null);

export function OpsProvider({ children }: { children: React.ReactNode }) {
  const { now, ready, remoteMode, emptyStart, sessionId, isOwner } = useRole();
  const office = useOffice();
  const [state, setState] = useState<State | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!ready || !now) return;
    if (remoteMode && !sessionId) {
      setState(null);
      setHydrated(false);
      return;
    }
    if (hydrated) return;
    let active = true;
    (async () => {
      const s = await loadStoreState<State>("ops", KEY, remoteMode);
      if (!active) return;
      setState(s ?? (remoteMode && emptyStart ? { ...fresh(now), tasks: [], projects: [], inventory: [], issues: [], inventoryLogs: [], expenses: [], seq: 1 } : fresh(now)));
      setHydrated(true);
    })();
    return () => { active = false; };
  }, [ready, now, remoteMode, sessionId, hydrated]);

  useEffect(() => {
    if (!hydrated || !state || !ready) return;
    if (remoteMode && !sessionId) return;
    persistStoreState("ops", KEY, state, remoteMode, (server, sent) => setState((cur) => (cur === sent ? server : cur)));
  }, [hydrated, state, ready, remoteMode, sessionId]);

  // Pick up changes made by other people without a manual refresh.
  useEffect(() => {
    if (!hydrated || !remoteMode || !sessionId) return;
    return subscribeStoreState<State>("ops", remoteMode, (data) => setState(data));
  }, [hydrated, remoteMode, sessionId]);

  const update = useCallback((fn: (s: State) => State) => setState((s) => (s ? fn(s) : s)), []);

  // Only the Super Admin holds the Trash list, so only the Super Admin's screen clears what is older than 2 days.
  useEffect(() => {
    if (!isOwner || !state?.trash?.some((t) => !isFresh(t))) return;
    setState((s) => (s ? { ...s, trash: (s.trash ?? []).filter((t) => isFresh(t)) } : s));
  }, [isOwner, state?.trash]);

  const value = useMemo<Ctx | null>(() => {
    if (!state || !now) return null;
    const today = ymd(now);
    const nowDt = dt(new Date());
    const availableOf = (st: State, itemId: string) => {
      const item = st.inventory.find((x) => x.id === itemId);
      if (!item) return 0;
      const out = st.issues.filter((x) => x.itemId === itemId && !x.returnedAt).reduce((s, x) => s + x.qty, 0);
      return Math.max(0, item.totalQty - out);
    };

    return {
      ...state,
      today,
      now,

      // ---- Tasks ----
      addTask: (t) => {
        const id = `TSK-${state.seq}`;
        update((st) => ({
          ...st,
          seq: st.seq + 1,
          tasks: [{ ...t, id, status: t.status ?? "pending", createdAt: nowDt, updates: [] }, ...st.tasks],
        }));
        if (t.assigneeId !== t.createdById) {
          office?.notify({ to: t.assigneeId, text: `New ${t.kind}: ${t.title}`, href: "/hrm/tasks", kind: "task" });
        }
        return id;
      },
      updateTask: (id, patch) => update((st) => ({
        ...st,
        tasks: st.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      })),
      addTaskUpdate: (id, byId, text, status, currentValue) => update((st) => ({
        ...st,
        tasks: st.tasks.map((t) => {
          if (t.id !== id) return t;
          const nextVal = currentValue !== undefined ? currentValue : t.currentValue;
          const nextStatus = status ?? (t.targetValue && nextVal !== undefined && nextVal >= t.targetValue ? "completed" : t.status);
          return {
            ...t,
            status: nextStatus,
            currentValue: nextVal,
            updates: [...t.updates, { at: nowDt, byId, text, status, currentValue }],
          };
        }),
      })),
      deleteTask: (id, by) => update((st) => moveToTrash(st, "tasks", [id], "Task", (r: TaskItem) => `${r.id} ${r.title}`, by ?? sessionId ?? "")),
      deleteProject: (id, by) => update((st) => moveToTrash(st, "projects", [id], "Project", (r: ProjectItem) => `${r.id} ${r.name}`, by ?? sessionId ?? "")),
      deleteExpense: (id, by) => update((st) => moveToTrash(st, "expenses", [id], "Expense", (r: ExpenseItem) => `${r.id} ${r.title} (Rs ${r.amount})`, by ?? sessionId ?? "")),
      deleteInventoryItem: (id, by) => update((st) => moveToTrash(st, "inventory", [id], "Inventory item", (r: InventoryItem) => `${r.id} ${r.name}`, by ?? sessionId ?? "")),
      trashItems: (state.trash ?? []).filter((t) => isFresh(t)),
      restoreTrash: (trashId) => update((st) => restoreFromTrash(st, trashId)),
      purgeTrash: (trashId) => update((st) => ({ ...st, trash: trashId === "all" ? [] : (st.trash ?? []).filter((t) => t.id !== trashId) })),

      // ---- Projects ----
      project: (id) => state.projects.find((p) => p.id === id),
      addProject: (p) => {
        const id = `PRJ-${state.seq}`;
        const milestones: ProjectMilestone[] = (p.milestones ?? []).map((m, i) => ({
          id: `M${Date.now().toString(36)}${i}`, title: m.title, dueDate: m.dueDate, done: false,
        }));
        update((st) => ({
          ...st,
          seq: st.seq + 1,
          projects: [{ ...p, id, createdAt: nowDt, progress: 0, status: "on_track", milestones, updates: [] }, ...st.projects],
        }));
        if (p.officerId !== p.createdById) {
          office?.notify({ to: p.officerId, text: `New project assigned: ${p.name} (${p.client})`, href: `/hrm/projects/${id}`, kind: "project" });
        }
        return id;
      },
      updateProject: (id, patch) => {
        const old = state.projects.find((p) => p.id === id);
        update((st) => ({
          ...st,
          projects: st.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        }));
        if (old && patch.officerId && patch.officerId !== old.officerId) {
          office?.notify({ to: patch.officerId, text: `Project ${old.name} (${old.client}) assigned to you`, href: `/hrm/projects/${id}`, kind: "project" });
        }
      },
      toggleMilestone: (projectId, milestoneId, byId) => update((st) => ({
        ...st,
        projects: st.projects.map((p) => {
          if (p.id !== projectId) return p;
          const milestones = p.milestones.map((m) => (m.id === milestoneId ? { ...m, done: !m.done } : m));
          const progress = milestones.length ? Math.round((milestones.filter((m) => m.done).length / milestones.length) * 100) : p.progress;
          const toggled = milestones.find((m) => m.id === milestoneId);
          return {
            ...p,
            milestones,
            progress,
            updates: [...p.updates, { at: nowDt, byId, text: `${toggled?.done ? "Completed" : "Re-opened"} milestone: ${toggled?.title}`, progress }],
          };
        }),
      })),
      approveMilestone: (projectId, milestoneId, byId) => update((st) => ({
        ...st,
        projects: st.projects.map((p) => (p.id !== projectId ? p : {
          ...p,
          milestones: p.milestones.map((m) => (m.id === milestoneId ? { ...m, done: true, approvedById: byId, approvedAt: nowDt } : m)),
        })),
      })),
      addMilestone: (projectId, title, dueDate) => update((st) => ({
        ...st,
        projects: st.projects.map((p) => {
          if (p.id !== projectId) return p;
          const milestones = [...p.milestones, { id: `M${Date.now().toString(36)}`, title, dueDate, done: false }];
          const progress = Math.round((milestones.filter((m) => m.done).length / milestones.length) * 100);
          return { ...p, milestones, progress };
        }),
      })),
      addProjectUpdate: (projectId, byId, text, progress, status) => update((st) => ({
        ...st,
        projects: st.projects.map((p) => (p.id !== projectId ? p : {
          ...p,
          progress,
          status: status ?? p.status,
          updates: [...p.updates, { at: nowDt, byId, text, progress }],
        })),
      })),
      requestProjectClosure: (projectId, byId, note, autoApprove) => {
        const prj = state.projects.find((p) => p.id === projectId);
        update((st) => ({
          ...st,
          projects: st.projects.map((p) => (p.id !== projectId ? p : {
            ...p,
            progress: 100,
            status: autoApprove ? "completed" : "pending_closure",
            closureReq: {
              byId, at: nowDt, note,
              stage: autoApprove ? "approved" : "pending_sa",
              ...(autoApprove ? { decidedById: byId, decidedAt: nowDt } : {}),
            },
            updates: [...p.updates, { at: nowDt, byId, text: autoApprove ? `Project marked completed: ${note}` : `Requested final delivery approval: ${note}`, progress: 100 }],
          })),
        }));
        if (!autoApprove && prj) {
          office?.notify({ to: "role:superadmin", text: `Project closure waiting for approval: ${prj.name} (${prj.client})`, href: `/hrm/projects/${projectId}`, kind: "project" });
        }
      },
      decideProjectClosure: (projectId, approve, byId, rejectNote) => {
        const prj = state.projects.find((p) => p.id === projectId);
        update((st) => ({
          ...st,
          projects: st.projects.map((p) => {
            if (p.id !== projectId || !p.closureReq) return p;
            return {
              ...p,
              status: approve ? "completed" : "at_risk",
              closureReq: { ...p.closureReq, stage: approve ? "approved" : "rejected", decidedById: byId, decidedAt: nowDt, rejectNote },
              updates: [...p.updates, { at: nowDt, byId, text: approve ? "Final delivery approved by Super Admin." : `Closure returned: ${rejectNote ?? ""}`, progress: p.progress }],
            };
          }),
        }));
        if (prj) {
          office?.notify({
            to: prj.officerId,
            text: approve ? `Project ${prj.name} delivery approved.` : `Project ${prj.name} closure returned: ${rejectNote}`,
            href: `/hrm/projects/${projectId}`, kind: "project",
          });
        }
      },

      // ---- Inventory ----
      availableQty: (itemId) => availableOf(state, itemId),
      addInventoryItem: (item, autoApprove) => {
        const id = `ITM-${String(state.seq).slice(-3).padStart(2, "0")}`;
        const status = autoApprove ? "approved" : "pending_sa";
        update((st) => ({
          ...st,
          seq: st.seq + 1,
          inventory: [{
            ...item, id, addedAt: nowDt, status,
            ...(autoApprove ? { approvedById: item.addedById, approvedAt: nowDt } : {}),
          }, ...st.inventory],
          inventoryLogs: [{
            id: `IL-${st.seq}`, at: nowDt, byId: item.addedById, itemId: id, kind: "stock_in", qty: item.totalQty,
            text: `Added ${item.totalQty} ${item.unit} of ${item.name}${autoApprove ? "" : " (pending approval)"}`,
          }, ...st.inventoryLogs],
        }));
        if (!autoApprove) {
          office?.notify({ to: "role:superadmin", text: `New inventory stock to approve: ${item.name} (${item.totalQty} ${item.unit})`, href: "/hrm/inventory", kind: "inventory" });
        }
        return id;
      },
      addStock: (itemId, qty, byId, note) => {
        const item = state.inventory.find((x) => x.id === itemId);
        if (!item || qty <= 0) return;
        update((st) => ({
          ...st,
          seq: st.seq + 1,
          inventory: st.inventory.map((x) => (x.id === itemId ? { ...x, totalQty: x.totalQty + qty } : x)),
          inventoryLogs: [{
            id: `IL-${st.seq}`, at: nowDt, byId, itemId, kind: "stock_in", qty,
            text: `Added +${qty} ${item.unit} to ${item.name}${note ? ` – ${note}` : ""}`,
          }, ...st.inventoryLogs],
        }));
      },
      decideInventoryItem: (itemId, approve, byId) => {
        const item = state.inventory.find((x) => x.id === itemId);
        if (!item) return;
        update((st) => ({
          ...st,
          seq: st.seq + 1,
          inventory: st.inventory.map((x) => (x.id === itemId ? { ...x, status: approve ? "approved" : "rejected", approvedById: byId, approvedAt: nowDt } : x)),
          inventoryLogs: [{
            id: `IL-${st.seq}`, at: nowDt, byId, itemId, kind: approve ? "approved" : "rejected", qty: item.totalQty,
            text: `${approve ? "Approved" : "Rejected"} stock entry: ${item.name}`,
          }, ...st.inventoryLogs],
        }));
        office?.notify({
          to: item.addedById,
          text: `Stock entry "${item.name}" was ${approve ? "approved" : "rejected"}.`,
          href: "/hrm/inventory", kind: "inventory",
        });
      },
      issueItem: (issue) => {
        const id = `ISS-${state.seq}`;
        const item = state.inventory.find((x) => x.id === issue.itemId);
        update((st) => ({
          ...st,
          seq: st.seq + 1,
          issues: [{ ...issue, id, issuedAt: nowDt }, ...st.issues],
          inventoryLogs: [{
            id: `IL-${st.seq + 1}`, at: nowDt, byId: issue.issuedById, itemId: issue.itemId, kind: "issue", qty: issue.qty,
            text: `Issued ${issue.qty} ${item?.unit ?? "pcs"} of ${item?.name ?? issue.itemId}${issue.serialTag ? ` (${issue.serialTag})` : ""}`,
          }, ...st.inventoryLogs],
        }));
        office?.notify({ to: issue.employeeId, text: `Asset issued to you: ${item?.name ?? issue.itemId} (${issue.qty})`, href: "/hrm/inventory", kind: "inventory" });
        return id;
      },
      returnItem: (issueId, byId, returnCondition) => {
        const iss = state.issues.find((x) => x.id === issueId);
        const item = iss ? state.inventory.find((x) => x.id === iss.itemId) : undefined;
        if (!iss || iss.returnedAt) return;
        update((st) => ({
          ...st,
          seq: st.seq + 1,
          issues: st.issues.map((x) => (x.id === issueId ? { ...x, returnedAt: nowDt, returnedById: byId, returnCondition } : x)),
          inventoryLogs: [{
            id: `IL-${st.seq}`, at: nowDt, byId, itemId: iss.itemId, kind: "return", qty: iss.qty,
            text: `Returned ${iss.qty} ${item?.unit ?? "pcs"} of ${item?.name ?? iss.itemId} (${returnCondition})`,
          }, ...st.inventoryLogs],
        }));
      },

      // ---- Expenses ----
      addExpense: (exp, submitterPanel) => {
        const id = `EXP-${state.seq}`;
        const needsSA = exp.amount > state.expenseSettings.saThreshold;
        let path: ApprovalStep[] = [];
        if (submitterPanel === "superadmin") path = [];
        else if (submitterPanel === "admin") path = needsSA ? ["pending_sa"] : [];
        else path = needsSA ? ["pending_admin", "pending_sa"] : ["pending_admin"];
        const stage: RequestStage = path[0] ?? "approved";
        update((st) => ({
          ...st,
          seq: st.seq + 1,
          expenses: [{ ...exp, id, createdAt: nowDt, path, stage, trail: [], paid: false }, ...st.expenses],
        }));
        if (stage === "pending_admin") {
          office?.notify({ to: "role:admin", text: `Expense to approve: ${exp.title} (${pkr(exp.amount)})`, href: "/hrm/expenses", kind: "expense" });
        } else if (stage === "pending_sa") {
          office?.notify({ to: "role:superadmin", text: `Expense to approve: ${exp.title} (${pkr(exp.amount)})`, href: "/hrm/expenses", kind: "expense" });
        }
        return id;
      },
      decideExpense: (id, decision, byId, note) => {
        const exp = state.expenses.find((x) => x.id === id);
        if (!exp || exp.stage === "approved" || exp.stage === "rejected") return;
        const step = exp.stage as ApprovalStep;
        const i = exp.path.indexOf(step);
        const next: RequestStage = decision === "rejected" ? "rejected" : i >= 0 && exp.path[i + 1] ? exp.path[i + 1] : "approved";
        update((st) => ({
          ...st,
          expenses: st.expenses.map((x) => (x.id === id ? {
            ...x,
            stage: next,
            trail: [...x.trail, { step, byId, at: nowDt, decision, note }],
          } : x)),
        }));
        if (next === "pending_sa") {
          office?.notify({ to: "role:superadmin", text: `Expense forwarded: ${exp.title} (${pkr(exp.amount)})`, href: "/hrm/expenses", kind: "expense" });
        } else {
          office?.notify({
            to: exp.submittedById,
            text: `Your expense "${exp.title}" (${pkr(exp.amount)}) was ${next === "approved" ? "approved" : `rejected${note ? `: ${note}` : ""}`}.`,
            href: "/hrm/expenses", kind: "expense",
          });
        }
      },
      markExpensePaid: (id, byId) => {
        const exp = state.expenses.find((x) => x.id === id);
        update((st) => ({
          ...st,
          expenses: st.expenses.map((x) => (x.id === id ? { ...x, paid: true, paidAt: nowDt, paidById: byId } : x)),
        }));
        if (exp) {
          office?.notify({ to: exp.submittedById, text: `Expense reimbursed / paid: ${exp.title} (${pkr(exp.amount)})`, href: "/hrm/expenses", kind: "expense" });
        }
      },
      saveExpenseSettings: (s) => update((st) => ({ ...st, expenseSettings: s })),

      reset: () => {
        resetStoreState("ops", KEY, remoteMode).catch(() => {});
        setState(fresh(new Date()));
      },
    };
  }, [state, now, remoteMode, update, office]);

  return <OpsContext.Provider value={value}>{children}</OpsContext.Provider>;
}

export function useOps() {
  return useContext(OpsContext);
}
