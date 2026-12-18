import { NextResponse } from "next/server";
import { backupStatus, runBackup } from "@/lib/backup-server";
import { appendAudit, isSupabaseConfigured } from "@/lib/supabase-server";
import { ensureAccessState, getSessionEmployeeId, isSuperAdminAccount } from "@/lib/server-auth";

async function superAdmin(): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const id = await getSessionEmployeeId();
  if (!id) return null;
  const access = await ensureAccessState();
  return isSuperAdminAccount(access, id) ? id : null;
}

/** Backup status and stored copies (Super Admin only). */
export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ supabase: false, r2: false, history: [], copies: null });
  const id = await superAdmin();
  if (!id) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  return NextResponse.json(await backupStatus());
}

/** Run a backup now (Super Admin only). */
export async function POST() {
  const id = await superAdmin();
  if (!id) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  const entry = await runBackup(id);
  await appendAudit(id, "backups", "run", entry.ok ? `Manual backup ${entry.key}` : `Manual backup failed: ${entry.error}`);
  return NextResponse.json(entry, { status: entry.ok ? 200 : 500 });
}
