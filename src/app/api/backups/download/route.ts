import { NextResponse } from "next/server";
import { buildSnapshot, pkDate, readBackup } from "@/lib/backup-server";
import { appendAudit, isSupabaseConfigured } from "@/lib/supabase-server";
import { getSessionAccount, isSuperAdminAccount } from "@/lib/server-auth";

/** Download the current data, or a stored backup (?key=daily/2026-12-18.json.gz). Super Admin only. */
export async function GET(req: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const who = await getSessionAccount();
  const id = who?.account.employeeId ?? null;
  const access = who?.access ?? null;
  if (!id || !access || !isSuperAdminAccount(access, id)) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const key = new URL(req.url).searchParams.get("key");
  try {
    const text = key ? await readBackup(key) : JSON.stringify(await buildSnapshot());
    const name = key ? key.replace(/^.*\//, "").replace(".gz", "") : `pinnacle-backup-${pkDate()}.json`;
    await appendAudit(id, "backups", "download", `Downloaded ${key ?? "current data"}`);
    return new NextResponse(text, { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Backup not found." }, { status: 404 });
  }
}
