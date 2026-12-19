import { NextResponse } from "next/server";
import { appendAudit, isSupabaseConfigured } from "@/lib/supabase-server";
import { ensureAccessState, findAccount, resetEmailFor, signResetToken } from "@/lib/server-auth";
import { sendMail } from "@/lib/mail";

const DONE = "If this is the Super Admin's email, a reset link has been sent. Check the inbox (and spam) – the link works for 30 minutes.";
const recent = new Map<string, number>();

/** Super Admin only: email a one-time password reset link. Always answers the same, so emails can't be guessed. */
export async function POST(req: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  const { email } = (await req.json().catch(() => ({}))) as { email?: string };
  const who = String(email ?? "").trim().toLowerCase();
  if (!who.includes("@")) return NextResponse.json({ error: "Enter the Super Admin email." }, { status: 400 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null;
  // One email per address per 2 minutes.
  const last = recent.get(who) ?? 0;
  if (Date.now() - last < 120_000) return NextResponse.json({ ok: true, message: DONE });
  recent.set(who, Date.now());

  const access = await ensureAccessState();
  const acc = findAccount(access, who);
  const to = acc ? resetEmailFor(acc) : null;
  if (!acc || !to || to !== who) {
    await appendAudit(acc?.employeeId ?? null, "auth", "reset_request_ignored", `Reset asked for ${who}`, { ip });
    return NextResponse.json({ ok: true, message: DONE });
  }
  const origin = req.headers.get("origin") || `https://${req.headers.get("host")}`;
  const link = `${origin}/reset?token=${encodeURIComponent(signResetToken(acc))}`;
  const err = await sendMail(to, "Reset your Pinnacle Office password", `
    <div style="font-family:Arial,sans-serif;max-width:480px">
      <h2 style="color:#0a2447">Pinnacle Office – password reset</h2>
      <p>Someone asked to reset the Super Admin password. If it was you, click the button below. The link works for <b>30 minutes</b> and only once.</p>
      <p><a href="${link}" style="display:inline-block;background:#0f766e;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Set a new password</a></p>
      <p style="color:#64748b;font-size:13px">If you did not ask for this, ignore this email – your password stays the same.</p>
    </div>`);
  await appendAudit(acc.employeeId, "auth", err ? "reset_mail_failed" : "reset_requested", err ?? `Reset link sent to ${to}`, { ip });
  if (err) return NextResponse.json({ error: err }, { status: 500 });
  return NextResponse.json({ ok: true, message: DONE });
}
