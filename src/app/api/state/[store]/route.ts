import { NextResponse } from "next/server";
import { appendAudit, deleteStore, isSupabaseConfigured, readStore, writeStore } from "@/lib/supabase-server";
import {
  ensureAccessState, getSessionEmployeeId, isSuperAdminAccount, mergeAndHashPasswords,
  sanitizeAccessState, type AccessState,
} from "@/lib/server-auth";

const STORES = new Set(["access", "office", "hr", "crm", "requests", "billing", "payroll", "ops"]);

export async function GET(_: Request, context: { params: Promise<{ store: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const { store } = await context.params;
  if (!STORES.has(store)) {
    return NextResponse.json({ error: "Unknown store." }, { status: 404 });
  }
  const employeeId = await getSessionEmployeeId();
  if (!employeeId) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const access = await ensureAccessState();
    const acc = access.accounts[employeeId];
    if (!acc || acc.suspended) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    if (store === "access") {
      return NextResponse.json({ data: sanitizeAccessState(access) });
    }
    const data = await readStore<unknown>(store);
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: "Failed to load data." }, { status: 500 });
  }
}

export async function PUT(req: Request, context: { params: Promise<{ store: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const { store } = await context.params;
  if (!STORES.has(store)) {
    return NextResponse.json({ error: "Unknown store." }, { status: 404 });
  }
  const employeeId = await getSessionEmployeeId();
  if (!employeeId) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const access = await ensureAccessState();
    const acc = access.accounts[employeeId];
    if (!acc || acc.suspended) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    const body = (await req.json()) as { data?: unknown };
    if (!body || typeof body.data !== "object" || body.data === null) {
      return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
    }

    if (store === "access") {
      if (!isSuperAdminAccount(access, employeeId)) {
        return NextResponse.json({ error: "Forbidden." }, { status: 403 });
      }
      const next = mergeAndHashPasswords(body.data as AccessState, access);
      await writeStore("access", next, employeeId);
      await appendAudit(employeeId, "access", "update", "Updated roles or account settings");
      return NextResponse.json({ ok: true });
    }

    await writeStore(store, body.data, employeeId);
    await appendAudit(employeeId, store, "save", `Saved ${store} state`);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to save data." }, { status: 500 });
  }
}

export async function DELETE(_: Request, context: { params: Promise<{ store: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const { store } = await context.params;
  if (!STORES.has(store)) {
    return NextResponse.json({ error: "Unknown store." }, { status: 404 });
  }
  const employeeId = await getSessionEmployeeId();
  if (!employeeId) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  try {
    const access = await ensureAccessState();
    if (!isSuperAdminAccount(access, employeeId)) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    await deleteStore(store);
    await appendAudit(employeeId, store, "reset", `Reset ${store} state`);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to reset store." }, { status: 500 });
  }
}
