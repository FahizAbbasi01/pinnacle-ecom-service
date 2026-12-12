/**
 * Approval chain for leave, short leave and attendance corrections:
 * Supervisor → Admin → Super Admin (set in Office Policy). People without a supervisor start at Admin.
 */
import type { Chain } from "./office-types";
import type { ApprovalStep, RequestStage } from "./hr-types";
import type { Role } from "./roles";

export const STEP_LABEL: Record<ApprovalStep, string> = {
  pending_sup: "Supervisor",
  pending_admin: "Admin",
  pending_sa: "Super Admin",
};

/** The steps a new request must pass. */
export function pathFor(chain: Chain, opts: { hasSupervisor: boolean; requesterPanel: Role }): ApprovalStep[] {
  const steps: ApprovalStep[] = {
    sup_admin_sa: ["pending_sup", "pending_admin", "pending_sa"],
    sup_admin: ["pending_sup", "pending_admin"],
    sup: ["pending_sup"],
    admin_sa: ["pending_admin", "pending_sa"],
    admin: ["pending_admin"],
  }[chain] as ApprovalStep[];
  let path = steps.filter((s) => s !== "pending_sup" || opts.hasSupervisor);
  // No supervisor and a "supervisor only" chain → Admin decides.
  if (!path.length) path = ["pending_admin"];
  // An Admin's own request skips the Admin step; the Super Admin's own request needs nobody.
  if (opts.requesterPanel === "admin") path = path.filter((s) => s !== "pending_admin");
  if (opts.requesterPanel === "admin" && !path.length) path = ["pending_sa"];
  if (opts.requesterPanel === "superadmin") path = [];
  return path;
}

export function firstStage(path: ApprovalStep[]): RequestStage {
  return path[0] ?? "approved";
}

export function nextStage(path: ApprovalStep[], current: RequestStage): RequestStage {
  const i = path.indexOf(current as ApprovalStep);
  return i >= 0 && path[i + 1] ? path[i + 1] : "approved";
}

/**
 * Can this person act on a request at its current step?
 * Supervisor step: the requester's supervisor. Admin step: an Admin with approval rights.
 * Super Admin step: the Super Admin. The Super Admin may also act at any step.
 */
export function canActOn(
  stage: RequestStage,
  who: { id: string; panel: Role; canApprove: boolean },
  requester: { id: string; supervisorId?: string },
): boolean {
  if (who.id === requester.id && who.panel !== "superadmin") return false;
  if (stage === "approved" || stage === "rejected") return false;
  if (who.panel === "superadmin") return true;
  if (stage === "pending_sup") return who.canApprove && requester.supervisorId === who.id;
  if (stage === "pending_admin") return who.canApprove && who.panel === "admin";
  return false;
}

/** Notification target for a step. */
export function targetFor(step: ApprovalStep, requester: { supervisorId?: string }): string {
  if (step === "pending_sup" && requester.supervisorId) return requester.supervisorId;
  return step === "pending_sa" ? "role:superadmin" : "role:admin";
}
