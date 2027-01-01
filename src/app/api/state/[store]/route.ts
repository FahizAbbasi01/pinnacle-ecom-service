import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { appendAudit, deleteStore, isSupabaseConfigured, readStore, readStoreStamp, readStoreVersioned, writeStore, writeStoreIfStamp } from "@/lib/supabase-server";
import { getSessionAccount, hashPassword, isSuperAdminAccount, ensureAccessState, mergeAndHashPasswords, sanitizeAccessState, type AccessState } from "@/lib/server-auth";
import { viewerFor } from "@/lib/viewer";
import { canonical as canon, etagFor, guard, merge3, redact, repairDuplicateIds, type Viewer } from "@/lib/server-policy";

const STORES = new Set(["access", "office", "hr", "crm", "requests", "billing", "payroll", "ops"]);
/** Modules whose every change is logged with old and new values (Data Retention policy 3.3). */
const SENSITIVE = new Set(["billing", "payroll", "ops", "office", "hr"]);
const ipOf = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null;
const pkToday = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
const MAX_AUDIT = 40;

type Ctx = { params: Promise<{ store: string }> };

/** Load a store – only the records and fields this person may see. */
/** Send the data with an ETag; if the caller already has this exact copy, send nothing (304). */
function tagged(req: Request, body: unknown) {
  const text = JSON.stringify(body);
  const etag = `"${createHash("sha1").update(text).digest("hex")}"`;
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers: { ETag: etag } });
  return new NextResponse(text, { status: 200, headers: { "content-type": "application/json", ETag: etag, "Cache-Control": "private, no-store" } });
}

export async function GET(req: Request, context: Ctx) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { store } = await context.params;
  if (!STORES.has(store)) return NextResponse.json({ error: "Unknown store." }, { status: 404 });
  try {
    const who = await viewerFor();
    if (!who) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    if (store === "access") return tagged(req, { data: sanitizeAccessState(who.access) });
    // Cheap check first: if nothing changed since the caller's copy, answer 304 without reading the data at all.
    const v = who.viewer;
    const stamp = await readStoreStamp(store);
    const etag = etagFor(stamp, v);
    if (stamp && req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers: { ETag: etag } });
    const data = await readStore<unknown>(store);
    const text = JSON.stringify({ data: data === null ? null : redact(store, data, v) });
    return new NextResponse(text, { status: 200, headers: { "content-type": "application/json", ETag: etag, "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Failed to load data." }, { status: 500 });
  }
}

async function ensureLogins(employeeIds: string[], byId: string) {
  try {
    const st = await ensureAccessState();
    let added = 0;
    for (const id of employeeIds) {
      if (st.accounts[id]) continue;
      const n = Object.values(st.accounts).reduce((m, a) => Math.max(m, Number(/^PES-(\d+)$/i.exec(a.userId)?.[1] ?? 0)), 0) + 1;
      st.accounts[id] = { employeeId: id, userId: `PES-${String(n).padStart(3, "0")}`, password: hashPassword("pinnacle@123"), profileId: "staff", overrides: {}, suspended: false };
      st.log = [...(st.log ?? []), { at: new Date().toISOString(), byId, text: `Login created for ${id} (${st.accounts[id].userId})` }];
      added++;
    }
    if (added) await writeStore("access", st, byId);
  } catch {
    /* the Super Admin can still press "Create login" in Roles & Access */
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
    const body = (await req.json()) as { data?: unknown; base?: unknown; delta?: boolean; tag?: string };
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
        const first = await writeStoreIfStamp(store, body.data, null, viewer.id);
        if (first === null) continue;
        await appendAudit(viewer.id, store, "create", `Started ${store}`, { ip: ipOf(req) });
        return NextResponse.json({ ok: true, data: body.data, etag: etagFor(first, viewer) });
      }
      // A save with no base copy means the sender never saw the stored data (a failed load). Refuse – it could wipe everything.
      if (body.base === undefined) return NextResponse.json({ error: "Please reload the page, then try again. Nothing was changed." }, { status: 409 });
      // Heal any records that share an id (same id = the list can't be merged, which would block the save).
      const base = repairDuplicateIds(body.base ?? redact(store, current, viewer));
      const { value, changes } = merge3(base, repairDuplicateIds(body.data), repairDuplicateIds(current));
      // The caller sent only what it changed (delta) and holds exactly the copy this save starts from: nobody saved in
      // between, so its own screen is already right – answer with a tiny "same" instead of sending the whole store back.
      const holdsLatest = body.delta === true && typeof body.tag === "string" && body.tag === etagFor(version, viewer) && canon(repairDuplicateIds(current)) === canon(current);
      if (!changes.length) {
        return NextResponse.json(holdsLatest ? { ok: true, same: true, etag: etagFor(version, viewer) } : { ok: true, data: redact(store, current, viewer), etag: etagFor(version, viewer) });
      }
      const err = guard(store, changes, viewer, { today: pkToday() });
      if (err) {
        await appendAudit(viewer.id, store, "blocked", err, { ip: ipOf(req) });
        return NextResponse.json({ error: err, data: redact(store, current, viewer) }, { status: 403 });
      }
      const stamp = await writeStoreIfStamp(store, value, version, viewer.id);
      if (stamp === null) continue; // someone saved meanwhile – merge again
      if (store === "hr") {
        // Every new employee gets a login (User ID + starting password) – even when an Admin, not the Super Admin, added them.
        const ids = changes.filter((c) => c.key === "employees" && c.action === "create" && c.id).map((c) => String(c.id));
        if (ids.length) await ensureLogins(ids, viewer.id);
      }
      if (SENSITIVE.has(store)) {
        for (const c of changes.slice(0, MAX_AUDIT)) {
          await appendAudit(viewer.id, store, c.action, `${c.key}${c.id ? ` ${c.id}` : ""}`, { recordId: `${c.key}/${c.id ?? ""}`, old: c.before ?? null, new: c.after ?? null, ip: ipOf(req) });
        }
      } else {
        await appendAudit(viewer.id, store, "save", changes.slice(0, 5).map((c) => `${c.action} ${c.key}${c.id ? ` ${c.id}` : ""}`).join(", "), { ip: ipOf(req) });
      }
      return NextResponse.json(holdsLatest ? { ok: true, same: true, etag: etagFor(stamp, viewer) } : { ok: true, data: redact(store, value, viewer), etag: etagFor(stamp, viewer) });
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
