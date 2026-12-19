import { NextResponse } from "next/server";
import { appendAudit, isSupabaseConfigured, writeStore } from "@/lib/supabase-server";
import { ensureAccessState, hashPassword, verifyResetToken } from "@/lib/server-auth";

/** Set a new Super Admin password from an emailed link. */
export async function POST(req: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { token, password } = (await req.json().catch(() => ({}))) as { token?: string; password?: string };
  const pw = String(password ?? "");
  if (pw.length < 8) return NextResponse.json({ error: "Use at least 8 characters." }, { status: 400 });
  const access = await ensureAccessState();
  const acc = verifyResetToken(String(token ?? ""), access);
  if (!acc) return NextResponse.json({ error: "This link has expired or was already used. Ask for a new one." }, { status: 400 });
  access.accounts[acc.employeeId] = { ...acc, password: hashPassword(pw) };
  await writeStore("access", access, acc.employeeId);
  await appendAudit(acc.employeeId, "auth", "password_reset", `${acc.userId} reset the password by email`, { ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null });
  return NextResponse.json({ ok: true });
}
