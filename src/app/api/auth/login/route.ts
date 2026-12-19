import { NextResponse } from "next/server";
import { appendAudit, isSupabaseConfigured, writeStore } from "@/lib/supabase-server";
import {
  SESSION_COOKIE, SESSION_MAX_AGE, ensureAccessState, findAccount, hashPassword, lockedUntil, recordLoginResult, sanitizeAccessState, signSessionToken, verifyPassword,
} from "@/lib/server-auth";

export async function POST(req: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  try {
    const body = (await req.json()) as { userId?: string; password?: string };
    const userId = String(body.userId ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!userId || !password) {
      return NextResponse.json({ error: "Enter your email or User ID, and password." }, { status: 400 });
    }

    const access = await ensureAccessState();
    const acc = findAccount(access, userId);
    if (!acc) {
      return NextResponse.json({ error: "Wrong email / User ID or password." }, { status: 401 });
    }
    const lock = await lockedUntil(acc.employeeId);
    if (lock) {
      const mins = Math.max(1, Math.ceil((lock - Date.now()) / 60000));
      return NextResponse.json({ error: `Too many wrong passwords. This account is locked – try again in ${mins} minute${mins === 1 ? "" : "s"}, or ask the Super Admin.` }, { status: 429 });
    }
    const check = verifyPassword(password, acc.password);
    if (!check.ok) {
      const { locked } = await recordLoginResult(acc.employeeId, false);
      if (locked) {
        await appendAudit(acc.employeeId, "auth", "locked", `${acc.userId} locked for 15 minutes after 5 wrong passwords`);
        return NextResponse.json({ error: "Too many wrong passwords. This account is locked for 15 minutes." }, { status: 429 });
      }
      await appendAudit(acc.employeeId, "auth", "login_failed", `Wrong password for ${acc.userId}`, { ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null });
      return NextResponse.json({ error: "Wrong email / User ID or password." }, { status: 401 });
    }
    if (acc.suspended) {
      return NextResponse.json({ error: "Your account is suspended. Please contact the office." }, { status: 403 });
    }

    await recordLoginResult(acc.employeeId, true);
    if (check.needsUpgrade) {
      access.accounts[acc.employeeId] = { ...acc, password: hashPassword(password) };
      await writeStore("access", access, acc.employeeId);
    }
    const signed = access.accounts[acc.employeeId];

    await appendAudit(acc.employeeId, "auth", "login", `${acc.userId} signed in`, { ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null });

    const token = signSessionToken(acc.employeeId, signed.password);
    const res = NextResponse.json({
      sessionId: acc.employeeId,
      access: sanitizeAccessState(access),
    });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Sign-in failed." }, { status: 500 });
  }
}
