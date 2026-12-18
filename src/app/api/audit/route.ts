import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase-server";
import { ensureAccessState, getSessionEmployeeId, isSuperAdminAccount } from "@/lib/server-auth";

/** Audit log, newest first (Super Admin only). ?area=&actor=&q=&before=<id> */
export async function GET(req: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ remote: false, rows: [] });
  const id = await getSessionEmployeeId();
  const access = id ? await ensureAccessState() : null;
  if (!id || !access || !isSuperAdminAccount(access, id)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const u = new URL(req.url).searchParams;
  let q = getSupabaseAdmin().from("portal_audit_logs").select("*").order("id", { ascending: false }).limit(200);
  if (u.get("area")) q = q.eq("area", u.get("area")!);
  if (u.get("actor")) q = q.eq("actor_id", u.get("actor")!);
  if (u.get("before")) q = q.lt("id", Number(u.get("before")));
  if (u.get("q")) q = q.ilike("detail", `%${u.get("q")!.replace(/[%_]/g, "")}%`);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: "Failed to load." }, { status: 500 });
  return NextResponse.json({ remote: true, rows: data ?? [] });
}
