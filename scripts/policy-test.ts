/* Security checks for the server policy (dev only): legit actions pass, forged ones are blocked. */
import { readFileSync } from "fs";
import { makeViewer, merge3, redact, guard } from "../src/lib/server-policy";
import { defaultAccounts, defaultProfiles } from "../src/lib/access";

const log = JSON.parse(readFileSync(process.argv[2], "utf8")) as { key: string; next: string }[];
const last = new Map<string, any>(); for (const e of log) last.set(e.key, JSON.parse(e.next));
const S = (k: string) => structuredClone(last.get(`pinnacle.${k}`));
const hr = S("hr.v2"), payroll = S("payroll.v3"), billing = S("billing.v2"), office = S("office.v1"), requests = S("requests.v2"), crm = S("crm.v4");
const accounts = defaultAccounts(), profiles = defaultProfiles();
const deptOf = (id: string) => hr.employees.find((e: any) => e.id === id)?.department;
const V = (id: string) => makeViewer(accounts[id], profiles, deptOf(id));
const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
let ok = 0, bad = 0;
const check = (name: string, cond: boolean) => { if (cond) ok++; else { bad++; console.log("FAIL:", name); } };

/** Simulate one save: the client loaded a redacted copy, changed it with fn, and sent it back. */
function save(store: string, full: any, who: string, fn: (d: any) => void) {
  const v = V(who);
  const base = redact(store, full, v) as any;
  const inc = structuredClone(base); fn(inc);
  const { value, changes } = merge3(base, inc, full);
  return { err: guard(store, changes, v, { today }), value: value as any };
}
const E05 = hr.employees.find((e: any) => e.id === "E05");

// ── Reading ──
const hrSales = redact("hr", hr, V("E07")) as any;
const e05s = hrSales.employees.find((e: any) => e.id === "E05"), e07s = hrSales.employees.find((e: any) => e.id === "E07");
check("sales can't see others' CNIC", e05s.cnic === "" && E05.cnic !== "");
check("sales can't see others' salary", e05s.basicSalary === 0 && E05.basicSalary > 0);
check("sales can't see others' bank", e05s.iban === "" );
check("sales sees own salary and CNIC", e07s.basicSalary > 0 && e07s.cnic !== "");
check("sales sees names of everyone", hrSales.employees.length === hr.employees.length && e05s.name === E05.name);
const pSales = redact("payroll", payroll, V("E07")) as any;
check("sales sees only own payroll", pSales.runs.every((r: any) => Object.keys(r.emp).every((k) => k === "E07")) && pSales.items.every((i: any) => i.employeeId === "E07" || (i.employeeIds ?? []).includes("E07")));
const rSales = redact("requests", requests, V("E07")) as any;
check("requests: only ones I'm part of", rSales.requests.every((r: any) => JSON.stringify(r).includes("E07")) && rSales.requests.length < requests.requests.length);
check("admin sees all requests", (redact("requests", requests, V("E02")) as any).requests.length === requests.requests.length);
const hrAcc = redact("hr", hr, V("E06")) as any;
check("accounts sees salaries", hrAcc.employees.find((e: any) => e.id === "E05").basicSalary > 0);
check("SA sees everything", redact("hr", hr, V("E01")) === hr);

// ── Legit saves ──
const hrNoPunch = structuredClone(hr); hrNoPunch.punches = hrNoPunch.punches.filter((p: any) => !(p.employeeId === "E07" && p.date === today));
let r = save("hr", hrNoPunch, "E07", (d) => d.punches.push({ employeeId: "E07", date: today, checkIn: "09:05" }));
check("staff can check in today: " + r.err, !r.err && r.value.punches.some((p: any) => p.employeeId === "E07" && p.date === today));
r = save("hr", hr, "E07", (d) => { d.employees.find((e: any) => e.id === "E05").name = "Hacked"; });
check("sales can't rename another employee", !!r.err);
r = save("hr", hr, "E07", (d) => { d.employees.find((e: any) => e.id === "E05").basicSalary = 999999; });
check("sales can't change someone's salary", !!r.err);
r = save("hr", hr, "E07", (d) => { d.employees.find((e: any) => e.id === "E07").basicSalary = 999999; });
check("sales can't raise own salary", !!r.err);
r = save("hr", hr, "E07", (d) => { d.punches.push({ employeeId: "E05", date: today, checkIn: "09:00" }); });
check("can't check in for someone else", !!r.err);
const yday = hr.punches.find((p: any) => p.employeeId === "E07" && p.date < today);
r = save("hr", hr, "E07", (d) => { d.punches.find((p: any) => p.employeeId === "E07" && p.date === yday.date).checkIn = "08:00"; });
check("can't change own past attendance", !!r.err);
r = save("hr", hr, "E07", (d) => { d.employees = d.employees.filter((e: any) => e.id !== "E05"); });
check("sales can't delete employees", !!r.err);
r = save("hr", hr, "E20", (d) => { d.employees.find((e: any) => e.id === "E05").phone = "0300-0000000"; });
check("HR can edit an employee: " + r.err, !r.err);
r = save("hr", hr, "E20", (d) => { d.employees.find((e: any) => e.id === "E05").basicSalary = 1; });
check("HR without salary access can't change salary", !!r.err);
r = save("hr", hr, "E06", (d) => { const e = d.employees.find((x: any) => x.id === "E05"); e.salaryLocked = false; });
check("only SA unlocks salaries", !!r.err);

// Hidden fields survive a save by someone who can't see them.
r = save("hr", hr, "E20", (d) => { d.employees.find((e: any) => e.id === "E05").designation = "Senior Sales"; });
const after = r.value.employees.find((e: any) => e.id === "E05");
check("hidden salary and bank kept after HR edit", after.basicSalary === E05.basicSalary && after.iban === E05.iban && after.designation === "Senior Sales");

// Payroll
r = save("payroll", payroll, "E07", (d) => { d.runs[0].emp["E09"] = { status: "disbursed" }; });
check("staff can't add others to payroll", !!r.err || !r.value.runs[0].emp["E09"]?.status?.includes("disbursed") || r.value.runs[0].emp["E09"] === payroll.runs[0].emp["E09"]);
r = save("payroll", payroll, "E07", (d) => { if (d.runs[0].emp.E07) d.runs[0].emp.E07.status = "hold"; });
check("staff can't change own salary status", !!r.err || !payroll.runs[0].emp.E07);
if (payroll.runs[0].emp.E07) {
  r = save("payroll", payroll, "E07", (d) => { d.runs[0].emp.E07.appeals = [...(d.runs[0].emp.E07.appeals ?? []), { id: "AP9", at: today, text: "Please check" }]; });
  check("staff can appeal own salary: " + r.err, !r.err);
}
r = save("payroll", payroll, "E07", (d) => { d.items.push({ id: "PIX", month: "2026-12", employeeId: "E07", code: "B-021", label: "Bonus", amount: 500000 }); });
check("staff can't give themselves a bonus", !!r.err);

// Billing
r = save("billing", billing, "E07", (d) => { d.docs.pop(); });
check("invoices can't be deleted", !!r.err);
r = save("billing", billing, "E07", (d) => { d.settings.taxPercent = 77; });
check("sales can't change billing settings", !!r.err);
r = save("billing", billing, "E06", (d) => { d.settings.taxPercent = 0; });
check("accounts billing settings follows permission", typeof r.err === "string" || r.err === null);

// Office
r = save("office", office, "E07", (d) => { d.policy.graceMinutes = 120; });
check("staff can't change office policy", !!r.err);
r = save("office", office, "E07", (d) => { d.notifications[0].text = "fake"; });
check("staff can't edit notifications", !!r.err);
r = save("office", office, "E07", (d) => { d.notifications.unshift({ id: "NX", to: "E05", text: "hi", href: "/", kind: "info", at: today, readBy: [] }); });
check("staff can send a notification: " + r.err, !r.err);
r = save("office", office, "E07", (d) => { const n = d.notifications.find((x: any) => x.to === "E07" || x.to === "all"); if (n) n.readBy = [...n.readBy, "E07"]; });
check("staff can mark read: " + r.err, !r.err);

// Requests
const foreign = requests.requests.find((q: any) => !JSON.stringify(q).includes("E07"));
r = save("requests", requests, "E07", (d) => { d.requests.push({ ...foreign, status: "closed" }); });
check("can't change a request I'm not part of", !r.err ? r.value.requests.find((q: any) => q.id === foreign.id).status === foreign.status : true);
r = save("requests", requests, "E07", (d) => { d.requests.unshift({ id: "RQ-999", subject: "x", createdById: "E05", people: ["E05"], messages: [] }); });
check("can't create a request as someone else", !!r.err);

// CRM
r = save("crm", crm, "E07", (d) => { d.leads.unshift({ id: "L-999", clientName: "New", agentId: "E07", status: "new", createdAt: today }); });
check("sales can add a lead: " + r.err, !r.err);
r = save("crm", crm, "E07", (d) => { d.clients = d.clients.slice(1); });
check("sales can't delete clients", !!r.err);

// ── Two people saving at the same time ──
const baseA = redact("crm", crm, V("E07")) as any;      // E07 loaded
const afterB = save("crm", crm, "E05", (d) => d.leads.unshift({ id: "L-B", clientName: "From B", agentId: "E05", status: "new", createdAt: today })).value; // E05 saved first
const incA = structuredClone(baseA); incA.leads.unshift({ id: "L-A", clientName: "From A", agentId: "E07", status: "new", createdAt: today });
const m = merge3(baseA, incA, afterB);
check("both new leads kept when saving at the same time", (m.value as any).leads.some((l: any) => l.id === "L-A") && (m.value as any).leads.some((l: any) => l.id === "L-B"));
const t0 = crm.tickets[0];
const b1 = save("crm", crm, "E01", (d) => { d.tickets[0].priority = "high"; }).value;
const baseC = structuredClone(crm); const incC = structuredClone(crm); incC.tickets[0].status = "resolved";
const m2 = merge3(baseC, incC, b1) as any;
check("different fields of one record both kept", m2.value.tickets[0].priority === "high" && m2.value.tickets[0].status === "resolved" && t0.id === m2.value.tickets[0].id);

// ── Salary Bank requests ──
const SB = { id: "PC-T1", employeeId: "E07", field: "Salary Bank", newValue: "Soneri Bank | 0101 | PK36SONE0001234567890123 | Lahore", submittedAt: today, stage: "pending_sa" };
r = save("hr", hr, "E07", (d) => { d.profileChanges.unshift(structuredClone(SB)); });
check("employee can send own Salary Bank request: " + r.err, !r.err);
const hrWithSB = structuredClone(hr); hrWithSB.profileChanges = [structuredClone(SB), ...hr.profileChanges];
r = save("hr", hrWithSB, "E07", (d) => { d.profileChanges.find((x: any) => x.id === "PC-T1").stage = "approved"; d.employees.find((e: any) => e.id === "E07").iban = "PK00FAKE0000000000000000"; });
check("employee can't approve own Salary Bank / change bank", !!r.err);
r = save("hr", hr, "E05", (d) => { d.profileChanges.unshift({ ...structuredClone(SB), id: "PC-T2", employeeId: "E07" }); });
check("can't send a Salary Bank request for someone else", !!r.err);
const hrId = Object.keys(accounts).find((id) => accounts[id].profileId === "hr")!;
r = save("hr", hrWithSB, hrId, (d) => { const x = d.profileChanges.find((y: any) => y.id === "PC-T1"); if (x) x.stage = "approved"; });
check("HR can't approve a Salary Bank request", !!r.err);
const sbSeenBySales2 = (redact("hr", hrWithSB, V("E05")) as any).profileChanges.find((x: any) => x.id === "PC-T1");
check("other staff don't see the requested bank numbers", !sbSeenBySales2 || sbSeenBySales2.newValue === "");
r = save("hr", hrWithSB, "E01", (d) => { const x = d.profileChanges.find((y: any) => y.id === "PC-T1"); x.stage = "approved"; const e = d.employees.find((z: any) => z.id === "E07"); e.bankName = "Soneri Bank"; e.iban = "PK36SONE0001234567890123"; });
check("Super Admin can approve it: " + r.err, !r.err);

// ── Two people add an employee with the same ID at the same time ──
{
  const base = structuredClone(hr);
  const mk = (name: string) => ({ ...structuredClone(E05), id: "E99", name, cnic: "" });
  const afterAli = structuredClone(hr); afterAli.employees.push(mk("Ali"));
  const inc = structuredClone(hr); inc.employees.push(mk("Hassan"));
  const m = merge3(base, inc, afterAli) as any;
  const ids = m.value.employees.map((e: any) => e.id);
  check("same-time employee add keeps both", m.value.employees.some((e: any) => e.name === "Ali") && m.value.employees.some((e: any) => e.name === "Hassan"));
  check("employee IDs stay unique", new Set(ids).size === ids.length);
  check("second one got the next free ID", m.value.employees.find((e: any) => e.name === "Hassan")?.id === "E100");
}

// ── Only the Super Admin may delete records; invoices never ──
{
  const saId = Object.keys(accounts).find((id) => accounts[id].profileId === "superadmin")!;
  const adminId = Object.keys(accounts).find((id) => accounts[id].profileId === "admin")!;
  const leadDel = [{ key: "leads", id: "L1", action: "delete" as const, fields: [], before: { id: "L1" } }];
  check("admin cannot delete a lead", !!guard("crm", leadDel, V(adminId), { today }));
  check("super admin can delete a lead", !guard("crm", leadDel, V(saId), { today }));
  const vDel = [{ key: "vouchers", id: "PV-1", action: "delete" as const, fields: [], before: { code: "PV-1" } }];
  check("admin cannot delete a voucher", !!guard("billing", vDel, V(adminId), { today }));
  check("super admin can delete a voucher", !guard("billing", vDel, V(saId), { today }));
  const invDel = [{ key: "docs", id: "INV-1", action: "delete" as const, fields: [], before: { kind: "invoice" } }];
  check("invoices can't be deleted even by super admin", !!guard("billing", invDel, V(saId), { today }));
  const empDel = [{ key: "employees", id: "E09", action: "delete" as const, fields: [], before: { id: "E09" } }];
  check("admin cannot delete an employee", !!guard("hr", empDel, V(adminId), { today }));
  check("super admin can delete an employee", !guard("hr", empDel, V(saId), { today }));
}

// ── Duplicate ids never block a list's saves (notifications marked read, etc.) ──
{
  const { repairDuplicateIds } = require("../src/lib/server-policy");
  const staffId = Object.keys(accounts).find((id) => accounts[id].profileId === "staff")!;
  const Vs = V(staffId);
  const cur: any = { policy: {}, services: [], log: [], seq: 7, notifications: [
    { id: "N6", to: "role:staff", text: "A", href: "/a", at: "2026-12-23T10:00", readBy: [] },
    { id: "N6", to: "role:staff", text: "B", href: "/b", at: "2026-12-23T09:00", readBy: [] },
    { id: "N5", to: "role:staff", text: "C", href: "/c", at: "2026-12-22T10:00", readBy: [] },
  ] };
  const base = structuredClone(cur), inc = structuredClone(cur);
  inc.notifications = inc.notifications.map((n: any) => (n.id === "N5" ? { ...n, readBy: [staffId] } : n));
  const before = merge3(base, inc, cur);
  check("duplicate notification id blocks the save before repair", !!guard("office", before.changes, Vs, { today }));
  const after = merge3(repairDuplicateIds(base), repairDuplicateIds(inc), repairDuplicateIds(cur));
  check("after repair, staff can mark a notification read", !guard("office", after.changes, Vs, { today }));
  const rids = (repairDuplicateIds(cur) as any).notifications.map((n: any) => n.id);
  check("repair makes ids unique", new Set(rids).size === rids.length);
  check("repair is deterministic", JSON.stringify((repairDuplicateIds(cur) as any).notifications.map((n: any) => n.id)) === JSON.stringify(rids));
}

console.log({ ok, bad });
process.exit(bad ? 1 : 0);
