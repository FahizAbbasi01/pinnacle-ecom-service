/**
 * SERVER POLICY – who may see and change what, checked on the server for every request.
 *
 * Reading:  redact() removes records and fields a person may not see (salaries, CNICs, bank details,
 *           other people's private requests, other people's payroll).
 * Saving:   merge3() applies only what this person actually changed (field by field) on top of the
 *           latest saved data, so two people saving at once no longer overwrite each other.
 *           guard() then checks every single change against the person's permissions.
 */
import { effectivePerm, type Account, type ModulePerm, type Profile } from "./access";

export type Viewer = {
  id: string;
  account: Account;
  profile?: Profile;
  isSA: boolean;
  seesSalary: boolean;
  dept?: string;
  perm: (slug: string) => ModulePerm;
};

type Obj = Record<string, unknown>;
type AnyState = Obj;

export function makeViewer(account: Account, profiles: Profile[], dept?: string): Viewer {
  const profile = profiles.find((p) => p.id === account.profileId);
  const isSA = profile?.id === "superadmin";
  return {
    id: account.employeeId,
    account,
    profile,
    isSA,
    seesSalary: isSA || (account.salary ?? profile?.salary ?? false),
    dept,
    perm: (slug) => effectivePerm(profile, account, slug),
  };
}

const lvl = (v: Viewer, slug: string) => v.perm(slug).level;
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);
/** Compare two values, ignoring the order of object keys. */
const canon = (x: unknown): string => JSON.stringify(x, (_k, val) => (isObj(val) ? Object.fromEntries(Object.keys(val).sort().map((k) => [k, val[k]])) : val));
const same = (a: unknown, b: unknown) => a === b || canon(a) === canon(b);

/** The id used to match records between saves. */
export function idOf(x: unknown): string | undefined {
  if (!isObj(x)) return undefined;
  // Attendance punches have no id of their own: one per employee per day.
  if (x.id === undefined && typeof x.employeeId === "string" && typeof x.date === "string") return `${x.employeeId}|${x.date}`;
  const id = x.id ?? x.code ?? x.month ?? x.employeeId;
  return typeof id === "string" || typeof id === "number" ? String(id) : undefined;
}
/** Small stable string hash (djb2) → base36, used to give a repeating id a new, unique value. */
function shortHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * Repair records that accidentally share an id (can happen when two people add at the same time).
 * The first one keeps its id; every later duplicate gets a new, unique id based on its own content,
 * computed the same way on every copy so the three-way merge still lines records up. Without this,
 * a single repeated id makes a whole list "unmergeable" and blocks everyone's saves to it.
 * Only touches records whose id lives in the `id` field (so vouchers, punches, payroll months are left alone).
 */
export function repairDuplicateIds(data: unknown): unknown {
  if (!isObj(data)) return data;
  let changed = false;
  const out: Obj = { ...data };
  for (const [k, v] of Object.entries(out)) {
    if (!Array.isArray(v) || v.length < 2 || !v.every((x) => isObj(x) && typeof (x as Obj).id === "string")) continue;
    const seen = new Set<string>();
    let touched = false;
    const list = (v as Obj[]).map((item) => {
      const id = item.id as string;
      if (!seen.has(id)) { seen.add(id); return item; }
      touched = true;
      const body = canon({ ...item, id: undefined, readBy: undefined });
      let nid = `${id}_${shortHash(body)}`;
      while (seen.has(nid)) nid = `${id}_${shortHash(body + nid)}`;
      seen.add(nid);
      return { ...item, id: nid };
    });
    if (touched) { out[k] = list; changed = true; }
  }
  return changed ? out : data;
}

/** A list of records that each have their own, unique id (so they can be merged one by one). */
const isIdList = (a: unknown): a is Obj[] => {
  if (!Array.isArray(a) || a.length === 0) return false;
  const ids = a.map(idOf);
  return ids.every((x) => x !== undefined) && new Set(ids).size === ids.length;
};
/** Both sides must be mergeable lists (or missing/empty) to merge record by record. */
const mergeable = (...xs: unknown[]) => xs.some(isIdList) && xs.every((x) => x === undefined || (Array.isArray(x) && (x.length === 0 || isIdList(x))));

/** Does this record belong to / involve the person (creator, assignee, employee, participant…)? */
export function involves(rec: unknown, who: string): boolean {
  if (!isObj(rec)) return false;
  for (const [k, val] of Object.entries(rec)) {
    if (typeof val === "string" && val === who && /(Id|ById)$/.test(k)) return true;
    if (Array.isArray(val) && (k === "people" || /Ids$/.test(k)) && val.includes(who)) return true;
  }
  return false;
}

/* ───────────────────────────── READING ───────────────────────────── */

const PERSONAL = ["fatherName", "cnic", "dob", "presentAddress", "permanentAddress", "emergencyContact", "lastEducation"] as const;
const MONEY = ["bankName", "accountNo", "bankCity", "iban"] as const;

/** Can the viewer see this employee's personal file (CNIC, address, documents)? */
export function seesPersonalFile(v: Viewer, emp: Obj): boolean {
  if (v.isSA || emp.id === v.id) return true;
  const p = v.perm("hrm/employees");
  if (p.level < 1) return false;
  if (p.scope === "all") return true;
  return p.scope === "dept" && !!v.dept && emp.department === v.dept;
}

function redactEmployee(v: Viewer, e: Obj): Obj {
  const out: Obj = { ...e };
  const self = e.id === v.id;
  if (!seesPersonalFile(v, e)) {
    for (const k of PERSONAL) if (k in out) out[k] = "";
    out.documents = [];
  }
  if (!self && !v.seesSalary) {
    for (const k of MONEY) if (k in out) out[k] = "";
    if ("basicSalary" in out) out.basicSalary = 0;
  }
  return out;
}

export function redact(store: string, data: unknown, v: Viewer): unknown {
  if (!isObj(data) || v.isSA) return data;
  const d: AnyState = { ...data };
  if (store === "hr") {
    if (Array.isArray(d.employees)) d.employees = (d.employees as Obj[]).map((e) => redactEmployee(v, e));
    if (Array.isArray(d.profileChanges) && lvl(v, "hrm/employees") < 2) d.profileChanges = (d.profileChanges as Obj[]).filter((x) => involves(x, v.id));
    // A requested Salary Bank (account numbers) is seen only by its owner and people who see salaries.
    if (Array.isArray(d.profileChanges) && !v.seesSalary) d.profileChanges = (d.profileChanges as Obj[]).map((x) => (x.field === "Salary Bank" && !involves(x, v.id) ? { ...x, newValue: "" } : x));
  }
  if (store === "payroll" && !v.seesSalary) {
    const mine = (x: Obj) => x.employeeId === v.id;
    if (Array.isArray(d.runs)) d.runs = (d.runs as Obj[]).map((r) => ({ ...r, emp: isObj(r.emp) && r.emp[v.id] ? { [v.id]: r.emp[v.id] } : {} }));
    if (Array.isArray(d.items)) d.items = (d.items as Obj[]).filter((x) => Array.isArray(x.employeeIds) ? (x.employeeIds as string[]).includes(v.id) : mine(x));
    if (Array.isArray(d.rules)) d.rules = (d.rules as Obj[]).filter(mine);
    if (Array.isArray(d.dues) && lvl(v, "hrm/dues") < 2) d.dues = (d.dues as Obj[]).filter(mine);
    if (Array.isArray(d.benefits) && lvl(v, "hrm/benefits") < 2) d.benefits = (d.benefits as Obj[]).filter(mine);
    if (Array.isArray(d.letters) && lvl(v, "hrm/letters") < 2) d.letters = (d.letters as Obj[]).filter(mine);
  }
  if (store === "requests" && v.perm("requests").scope !== "all") {
    if (Array.isArray(d.requests)) d.requests = (d.requests as Obj[]).filter((r) => involves(r, v.id));
  }
  return d;
}

/* ───────────────────────────── SAVING ───────────────────────────── */

export type Change = { key: string; id?: string; action: "create" | "update" | "delete"; fields: string[]; before?: unknown; after?: unknown };

/** Deep three-way merge of one value: what changed from base to incoming is applied on top of current. */
function mergeValue(base: unknown, inc: unknown, cur: unknown): unknown {
  if (same(base, inc)) return cur;
  if (Array.isArray(inc) && mergeable(base, inc, cur)) {
    return mergeList(base as Obj[] | undefined, inc as Obj[], Array.isArray(cur) ? (cur as Obj[]) : []).value;
  }
  if (isObj(inc) && (isObj(base) || base === undefined) && (isObj(cur) || cur === undefined)) {
    const b = (base ?? {}) as Obj, c = (cur ?? {}) as Obj, out: Obj = { ...c };
    for (const k of new Set([...Object.keys(b), ...Object.keys(inc)])) {
      if (same(b[k], inc[k])) continue;
      if (!(k in inc)) delete out[k]; else out[k] = mergeValue(b[k], inc[k], c[k]);
    }
    return out;
  }
  return inc;
}

/** Merge a list of records by id. Reports one change per record that this person created, changed or removed. */
function mergeList(base: Obj[] | undefined, inc: Obj[], cur: Obj[], key = ""): { value: Obj[]; changes: Change[] } {
  const changes: Change[] = [];
  const b = new Map((base ?? []).map((x) => [idOf(x)!, x]));
  const im = new Map(inc.map((x) => [idOf(x)!, x]));
  const cm = new Map(cur.map((x) => [idOf(x)!, x]));
  const out: Obj[] = [];
  for (const c of cur) {
    const id = idOf(c)!;
    const bi = b.get(id), ii = im.get(id);
    if (bi && !ii) { changes.push({ key, id, action: "delete", fields: [], before: c }); continue; }
    if (bi && ii && !same(bi, ii)) {
      const fields = [...new Set([...Object.keys(bi), ...Object.keys(ii)])].filter((f) => !same(bi[f], ii[f]));
      const merged = mergeValue(bi, ii, c) as Obj;
      // A notification's readBy must never lose a reader: union everyone who has marked it read.
      if (key === "notifications" && (Array.isArray(ii.readBy) || Array.isArray((c as Obj).readBy))) {
        merged.readBy = [...new Set([...((c as Obj).readBy as string[] ?? []), ...((ii.readBy as string[]) ?? [])])];
      }
      changes.push({ key, id, action: "update", fields, before: c, after: merged });
      out.push(merged);
      continue;
    }
    out.push(c);
  }
  const added: Obj[] = [];
  const taken = new Set<string>([...cm.keys(), ...im.keys()]);
  for (const [id, ii0] of im) {
    if (b.has(id)) continue;
    let ii = ii0;
    if (cm.has(id)) {
      // Two people added a record with the same ID at the same time: keep both, give this one the next free ID.
      if (same(cm.get(id), ii0) || key === "punches") continue;
      const m = /^(.*?)(\d+)$/.exec(id);
      if (!m) continue;
      let n = Number(m[2]);
      let nid = id;
      while (taken.has(nid)) nid = `${m[1]}${String(++n).padStart(m[2].length, "0")}`;
      taken.add(nid);
      ii = { ...ii0, id: nid };
    }
    changes.push({ key, id: idOf(ii)!, action: "create", fields: Object.keys(ii), after: ii });
    added.push(ii);
  }
  const front = added.length > 0 && idOf(inc[0]) === idOf(added[0]);
  return { value: front ? [...added, ...out] : [...out, ...added], changes };
}

/**
 * Three-way merge of a whole store: what changed from `base` (what this person last loaded or saved)
 * to `incoming` (what they send now) is applied on top of `current` (the latest saved data).
 * Fields hidden from the person are never in base or incoming, so they are always kept.
 */
export function merge3(base: unknown, incoming: unknown, current: unknown): { value: unknown; changes: Change[] } {
  if (!isObj(incoming)) return { value: incoming, changes: [{ key: "", action: "update", fields: [], before: current, after: incoming }] };
  const b = (isObj(base) ? base : {}) as Obj, cur = (isObj(current) ? current : {}) as Obj;
  const out: Obj = { ...cur };
  const changes: Change[] = [];
  for (const k of new Set([...Object.keys(b), ...Object.keys(incoming)])) {
    if (same(b[k], incoming[k])) continue;
    const inc = incoming[k];
    if (Array.isArray(inc) && mergeable(b[k], inc, cur[k])) {
      const r = mergeList(b[k] as Obj[] | undefined, inc as Obj[], Array.isArray(cur[k]) ? (cur[k] as Obj[]) : [], k);
      out[k] = r.value;
      changes.push(...r.changes);
      continue;
    }
    if (!(k in incoming)) { changes.push({ key: k, action: "delete", fields: [], before: cur[k] }); delete out[k]; continue; }
    const merged = mergeValue(b[k], inc, cur[k]);
    changes.push({ key: k, action: k in b ? "update" : "create", fields: [k], before: cur[k], after: merged });
    out[k] = merged;
  }
  return { value: out, changes };
}

/* ───────────────────────────── PERMISSIONS ───────────────────────────── */

type Rule = { module: string | string[]; settings?: boolean; selfCreate?: boolean; noDelete?: boolean };

/** Which permission each part of each store needs. */
const RULES: Record<string, Record<string, Rule>> = {
  crm: {
    clients: { module: "crm/clients" }, leads: { module: "crm/leads" }, followUps: { module: "crm/leads", selfCreate: true },
    tickets: { module: "crm/complaints" }, visitors: { module: "crm/visitors" },
    calls: { module: "crm/calls-chats", selfCreate: true }, chats: { module: "crm/calls-chats", selfCreate: true },
    extensions: { module: "crm/calls-chats", settings: true }, sla: { module: "crm/complaints", settings: true }, autoAssign: { module: "crm/leads", settings: true },
  },
  billing: {
    settings: { module: "settings/billing", settings: true }, sampleBanks: { module: "settings/billing", settings: true },
    docs: { module: ["crm/invoices", "crm/recoveries"], noDelete: true },
    vouchers: { module: ["crm/vouchers", "crm/invoices"] }, notices: { module: "notices" },
  },
  ops: {
    tasks: { module: "hrm/tasks" }, projects: { module: "hrm/projects" },
    inventory: { module: "hrm/inventory" }, issues: { module: "hrm/inventory", selfCreate: true }, inventoryLogs: { module: "hrm/inventory", selfCreate: true },
    expenses: { module: "hrm/expenses", selfCreate: true }, expenseSettings: { module: "hrm/expenses", settings: true },
  },
  payroll: {
    runs: { module: "hrm/payroll" }, items: { module: "hrm/payroll" }, rules: { module: "hrm/payroll", settings: true },
    dues: { module: "hrm/dues" }, benefits: { module: "hrm/benefits" }, letters: { module: "hrm/letters" },
  },
};
const FREE_KEYS = new Set(["seq", "seededThrough"]);

const maxLevel = (v: Viewer, m: string | string[]) => Math.max(...(Array.isArray(m) ? m : [m]).map((s) => lvl(v, s)));
const SALARY_FIELDS = new Set(["basicSalary", "salaryLocked", ...MONEY]);
const PERSONAL_FIELDS = new Set<string>([...PERSONAL, "documents"]);

/** Returns a reason when any change is not allowed, otherwise null. */
export function guard(store: string, changes: Change[], v: Viewer, opts: { today: string; current?: AnyState } = { today: "" }): string | null {
  // Invoices and quotations can never be deleted – not even by the Super Admin.
  for (const c of changes) if (c.action === "delete" && RULES[store]?.[c.key]?.noDelete) return `Invoices and quotations can't be deleted`;
  if (v.isSA) return null;
  for (const c of changes) {
    const key = c.key;
    if (FREE_KEYS.has(key)) continue;
    const rec = (c.after ?? c.before) as Obj | undefined;
    const mineNow = involves(c.after, v.id) || involves(c.before, v.id);
    const label = `${store}/${key}${c.id ? ` ${c.id}` : ""}`;

    if (store === "office") {
      if (key === "notifications") {
        if (c.action === "create") continue;
        // Trimming old notifications off the list (the list is capped) is a delete; allow it so marking
        // read is never rejected just because an old notification scrolled off.
        if (c.action === "delete") continue;
        if (c.action === "update" && c.fields.every((f) => f === "readBy")) continue;
        return `Not allowed to change notifications (${label})`;
      }
      if (key === "policy" && lvl(v, "settings/policy") >= 2) continue;
      if (key === "services" && c.action === "delete") return `Only the Super Admin can delete a service.`;
      if (key === "services" && lvl(v, "crm/services") >= 2) continue;
      if (key === "log" && c.action === "create" && (lvl(v, "settings/policy") >= 2 || lvl(v, "crm/services") >= 2 || lvl(v, "settings/billing") >= 2)) continue;
      return `Not allowed: ${label}`;
    }

    if (store === "requests") {
      if (key !== "requests") return `Not allowed: ${label}`;
      if (c.action === "delete") return `Requests can't be deleted (${label})`;
      if (c.action === "create" && (rec?.createdById === v.id)) continue;
      if (c.action === "update" && (involves(c.before, v.id) || v.perm("requests").scope === "all")) continue;
      return `Not allowed: ${label}`;
    }

    if (store === "hr") {
      if (key === "employees") {
        if (c.action === "create") { if (lvl(v, "hrm/employees") >= 2) continue; return `Not allowed to add employees`; }
        if (c.action === "delete") return `Only the Super Admin can delete an employee.`;
        const emp = (c.before ?? {}) as Obj;
        const self = emp.id === v.id;
        if (c.fields.some((f) => f === "salaryLocked") && !v.isSA) return "Only the Super Admin can lock or unlock a salary";
        if (c.fields.some((f) => f === "basicSalary") && emp.salaryLocked) return "This salary is locked – only the Super Admin can change it";
        if (c.fields.some((f) => SALARY_FIELDS.has(f)) && !v.seesSalary) return "Not allowed to change salary or bank details";
        if (self && c.fields.every((f) => f === "picture" || f === "documents")) continue;
        if (lvl(v, "hrm/employees") >= 2 && seesPersonalFile(v, emp)) continue;
        if (c.fields.some((f) => PERSONAL_FIELDS.has(f)) && !seesPersonalFile(v, emp)) return "Not allowed to change this employee's file";
        return `Not allowed to edit ${emp.name ?? "this employee"}`;
      }
      if (key === "punches") {
        const p = (c.after ?? c.before) as Obj;
        if (lvl(v, "hrm/attendance") >= 2 && v.perm("hrm/attendance").scope !== "own") continue;
        if (p?.employeeId === v.id && p?.date === opts.today && c.action !== "delete") continue;
        return "You can only check in or out for yourself, today";
      }
      if (key === "leaves" || key === "corrections" || key === "profileChanges") {
        if (c.action === "create" && key === "profileChanges" && rec?.field === "Salary Bank" && rec?.employeeId !== v.id && !v.seesSalary) return "Only the employee can ask for a new Salary Bank";
        if (c.action === "create" && (rec?.employeeId === v.id || lvl(v, "hrm/attendance") >= 2 || lvl(v, "hrm/employees") >= 2)) continue;
        if (c.action === "update" && key === "profileChanges" && (c.before as Obj | undefined)?.field === "Salary Bank") return "Only the Super Admin can approve a new Salary Bank";
        if (c.action === "update" && (mineNow || lvl(v, "hrm/attendance") >= 2 || lvl(v, "hrm/approvals") >= 1 || lvl(v, "hrm/employees") >= 2 || v.profile?.approve)) continue;
        return `Not allowed: ${label}`;
      }
      if (key === "holidays") { if (lvl(v, "settings/policy") >= 2 || lvl(v, "hrm/attendance") >= 3) continue; return "Not allowed to change holidays"; }
      return `Not allowed: ${label}`;
    }

    const rule = RULES[store]?.[key];
    if (!rule) return `Not allowed: ${label}`;
    const L = maxLevel(v, rule.module);
    if (store === "payroll" && key !== "dues" && key !== "benefits" && key !== "letters" && !v.seesSalary) {
      // Staff may only add an appeal to their own salary entry.
      if (key === "runs" && c.action === "update" && c.fields.every((f) => f === "emp")) {
        const be = ((c.before as Obj)?.emp ?? {}) as Obj, ae = ((c.after as Obj)?.emp ?? {}) as Obj;
        const touched = [...new Set([...Object.keys(be), ...Object.keys(ae)])].filter((k) => !same(be[k], ae[k]));
        const mineOnly = touched.every((k) => k === v.id);
        const appealsOnly = mineOnly && touched.every((k) => {
          const x = (be[k] ?? {}) as Obj, y = (ae[k] ?? {}) as Obj;
          return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((f) => !same(x[f], y[f])).every((f) => f === "appeals");
        });
        if (appealsOnly) continue;
      }
      return "Not allowed to change payroll";
    }
    if (rule.settings) { if (L >= 3 || (L >= 2 && store !== "ops")) continue; return `Not allowed to change settings (${label})`; }
    // Only the Super Admin may delete records (the Super Admin already returned null at the top of guard).
    if (c.action === "delete") return rule.noDelete ? `Invoices and quotations can't be deleted` : `Only the Super Admin can delete records.`;
    if (c.action === "create") { if (L >= 2 || (rule.selfCreate && L >= 1 && mineNow) || (L >= 1 && mineNow)) continue; return `Not allowed to add (${label})`; }
    if (L >= 2 || (L >= 1 && mineNow)) continue;
    return `Not allowed to change (${label})`;
  }
  return null;
}
