import { NextResponse } from "next/server";
import { appendAudit, isSupabaseConfigured, readStore, writeStore } from "@/lib/supabase-server";
import { getSessionAccount, isSuperAdminAccount, type AccessState } from "@/lib/server-auth";

/**
 * Super Admin only: remove the sample people, clients, invoices etc. from the live database.
 * Keeps: Super Admin account(s) and their employee card, roles/profiles, office policy, price list,
 * holidays, billing settings. A safety copy of everything is saved first under "sample_backup".
 */
const ARRAY_STORES = ["crm", "requests", "billing", "payroll", "ops"] as const;
type Obj = Record<string, unknown>;

const emptyArrays = (o: Obj, keep: string[] = []): Obj =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) && !keep.includes(k) ? [] : v]));

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Database is not connected." }, { status: 503 });
  if (process.env.SAMPLE_START !== "true") return NextResponse.json({ error: "There is no sample data on this portal." }, { status: 400 });
  const s = await getSessionAccount();
  if (!s || !isSuperAdminAccount(s.access, s.account.employeeId)) return NextResponse.json({ error: "Only the Super Admin can do this." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as { confirm?: string };
  if (body.confirm !== "CLEAR") return NextResponse.json({ error: "Type CLEAR to confirm." }, { status: 400 });

  const by = s.account.employeeId;
  const keepEmp = new Set(Object.values(s.access.accounts).filter((a) => a.profileId === "superadmin").map((a) => a.employeeId));
  const names = ["access", "hr", "office", ...ARRAY_STORES];
  const before: Record<string, unknown> = {};
  for (const n of names) before[n] = await readStore(n);
  await writeStore("sample_backup", { at: new Date().toISOString(), by, data: before }, by);

  const done: string[] = [];
  const hr = before.hr as (Obj & { employees?: { id: string }[] }) | null;
  if (hr) {
    await writeStore("hr", { ...emptyArrays(hr, ["holidays"]), employees: (hr.employees ?? []).filter((e) => keepEmp.has(e.id)) }, by);
    done.push("hr");
  }
  for (const n of ARRAY_STORES) {
    const st = before[n] as Obj | null;
    if (!st) continue;
    const next = emptyArrays(st);
    if (n === "crm") { next.extensions = {}; next.autoAssign = { enabled: false, agentIds: [], nextIndex: 0 }; }
    await writeStore(n, next, by);
    done.push(n);
  }
  const office = before.office as Obj | null;
  if (office) { await writeStore("office", { ...office, log: [], notifications: [] }, by); done.push("office"); }

  const access = before.access as AccessState | null;
  if (access) {
    const accounts = Object.fromEntries(Object.entries(access.accounts).filter(([, a]) => a.profileId === "superadmin"));
    await writeStore("access", { ...access, accounts }, by);
    done.push("access");
  }
  await appendAudit(by, "system", "clear_sample", `Cleared sample data (${done.join(", ")}). Safety copy kept.`, { ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null });
  return NextResponse.json({ ok: true, cleared: done });
}
