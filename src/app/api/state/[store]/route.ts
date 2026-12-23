import { NextResponse } from "next/server";
import { appendAudit, deleteStore, isSupabaseConfigured, readStore, readStoreVersioned, writeStore, writeStoreIf } from "@/lib/supabase-server";
import { getSessionAccount, isSuperAdminAccount, mergeAndHashPasswords, sanitizeAccessState, type AccessState } from "@/lib/server-auth";
import { guard, makeViewer, merge3, redact, repairDuplicateIds, type Viewer } from "@/lib/server-policy";

const STORES = new Set(["access", "office", "hr", "crm", "requests", "billing", "payroll", "ops"]);
/** Modules whose every change is logged with old and new values (Data Retention policy 3.3). */
const SENSITIVE = new Set(["billing", "payroll", "ops", "office", "hr"]);
const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null;
const pkToday = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const MAX_AUDIT = 40;

type Ctx = { params: Promise<{ store: string }> };

async function viewerFor(): Promise<{ viewer: Viewer; access: AccessState } | null> {
  const s = await getSessionAccount();
  if (!s) return null;
  const hr = await readStore<{ employees?: { id: string; department?: string }[] }>("hr");
  const dept = hr?.employees?.find((e) => e.id === s.account.employeeId)?.department;
  return { viewer: makeViewer(s.account, s.access.profiles, dept), access: s.access };
}

/** Load a store – only the records and fields this person may see. */
export async function GET(_: Request, context: Ctx) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { store } = await context.params;
  if (!STORES.has(store)) return NextResponse.json({ error: "Unknown store." }, { status: 404 });
  try {
    const who = await viewerFor();
    if (!who) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    if (store === "access") return NextResponse.json({ data: sanitizeAccessState(who.access) });
    const data = await readStore<unknown>(store);
    return NextResponse.json({ data: data === null ? null : redact(store, data, who.viewer) });
  } catch {
    return NextResponse.json({ error: "Failed to load data." }, { status: 500 });
  }
}

/**
 * Save a store. The client sends what it loaded (`base`) and what it has now (`data`).
 * Only the person's own changes are applied on top of the latest saved data, and each change is
 * checked against their permissions. The merged result (what they may see) is sent back.
 */
export async function PUT(req: Request, context: Ctx) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { store } = await context.params;
  if (!STORES.has(store)) return NextResponse.json({ error: "Unknown store." }, { status: 404 });
  try {
    const who = await viewerFor();
    if (!who) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    const { viewer, access } = who;
    const body = (await req.json()) as { data?: unknown; base?: unknown };
    if (!body || typeof body.data !== "object" || body.data === null) return NextResponse.json({ error: "Invalid payload." }, { status: 400 });

    if (store === "access") {
      if (!isSuperAdminAccount(access, viewer.id)) return NextResponse.json({ error: "Only the Super Admin can change roles and passwords." }, { status: 403 });
      const next = mergeAndHashPasswords(body.data as AccessState, access);
      const activeSA = (st: AccessState) => Object.values(st.accounts).filter((x) => x.profileId === "superadmin" && !x.suspended).length;
      if (activeSA(next) > 1 && activeSA(next) > activeSA(access)) return NextResponse.json({ error: "Only one Super Admin is allowed." }, { status: 403 });
      const me = next.accounts[viewer.id];
      if (!me || me.profileId !== "superadmin" || me.suspended) return NextResponse.json({ error: "You can't remove your own Super Admin access. Ask another Super Admin." }, { status: 403 });
      await writeStore("access", next, viewer.id);
      await appendAudit(viewer.id, "access", "update", "Updated roles or account settings", { ip: ipOf(req) });
      return NextResponse.json({ ok: true });
    }

    for (let attempt = 0; attempt < 4; attempt++) {
      const { data: current, version } = await readStoreVersioned<unknown>(store);
      // First save ever (empty database): the Super Admin's copy becomes the starting data.
      if (current === null) {
        if (!viewer.isSA) return NextResponse.json({ error: "The Super Admin must open the portal first." }, { status: 409 });
        if (!(await writeStoreIf(store, body.data, null, viewer.id))) continue;
        await appendAudit(viewer.id, store, "create", `Started ${store}`, { ip: ipOf(req) });
        return NextResponse.json({ ok: true, data: body.data });
      }
      // Heal any records that share an id (same id = the list can't be merged, which would block the save).
      const base = repairDuplicateIds(body.base ?? redact(store, current, viewer));
      const { value, changes } = merge3(base, repairDuplicateIds(body.data), repairDuplicateIds(current));
      if (!changes.length) return NextResponse.json({ ok: true, data: redact(store, current, viewer) });
      const err = guard(store, changes, viewer, { today: pkToday() });
      if (err) {
        await appendAudit(viewer.id, store, "blocked", err, { ip: ipOf(req) });
        return NextResponse.json({ error: err, data: redact(store, current, viewer) }, { status: 403 });
      }
      if (!(await writeStoreIf(store, value, version, viewer.id))) continue; // someone saved meanwhile – merge again
      if (SENSITIVE.has(store)) {
        for (const c of changes.slice(0, MAX_AUDIT)) {
          await appendAudit(viewer.id, store, c.action, `${c.key}${c.id ? ` ${c.id}` : ""}`, { recordId: `${c.key}/${c.id ?? ""}`, old: c.before ?? null, new: c.after ?? null, ip: ipOf(req) });
        }
      } else {
        await appendAudit(viewer.id, store, "save", changes.slice(0, 5).map((c) => `${c.action} ${c.key}${c.id ? ` ${c.id}` : ""}`).join(", "), { ip: ipOf(req) });
      }
      return NextResponse.json({ ok: true, data: redact(store, value, viewer) });
    }
    return NextResponse.json({ error: "Busy – please try again." }, { status: 409 });
  } catch {
    return NextResponse.json({ error: "Failed to save data." }, { status: 500 });
  }
}

export async function DELETE(req: Request, context: Ctx) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { store } = await context.params;
  if (!STORES.has(store)) return NextResponse.json({ error: "Unknown store." }, { status: 404 });
  try {
    // Live business records can never be wiped from the portal (Data Retention policy).
    if (process.env.ALLOW_SAMPLE_RESET !== "true") return NextResponse.json({ error: "Reset is disabled on the live portal." }, { status: 403 });
    const who = await getSessionAccount();
    if (!who || !isSuperAdminAccount(who.access, who.account.employeeId)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    await deleteStore(store);
    await appendAudit(who.account.employeeId, store, "reset", `Reset ${store} state`, { ip: ipOf(req) });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to reset store." }, { status: 500 });
  }
}
