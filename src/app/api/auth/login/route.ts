import { NextResponse } from "next/server";
import { appendAudit, isSupabaseConfigured, writeStore } from "@/lib/supabase-server";
import {
  SESSION_COOKIE, ensureAccessState, hashPassword, sanitizeAccessState, signSessionToken, verifyPassword,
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
      return NextResponse.json({ error: "Enter your User ID and password." }, { status: 400 });
    }

    const access = await ensureAccessState();
    const acc = Object.values(access.accounts).find((x) => x.userId.toLowerCase() === userId);
    if (!acc) {
      return NextResponse.json({ error: "Wrong User ID or password." }, { status: 401 });
    }
    const check = verifyPassword(password, acc.password);
    if (!check.ok) {
      await appendAudit(acc.employeeId, "auth", "login_failed", `Wrong password for ${acc.userId}`, { ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null });
      return NextResponse.json({ error: "Wrong User ID or password." }, { status: 401 });
    }
    if (acc.suspended) {
      return NextResponse.json({ error: "Your account is suspended. Please contact the office." }, { status: 403 });
    }

    if (check.needsUpgrade) {
      access.accounts[acc.employeeId] = { ...acc, password: hashPassword(password) };
      await writeStore("access", access, acc.employeeId);
    }

    await appendAudit(acc.employeeId, "auth", "login", `${acc.userId} signed in`, { ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? null });

    const token = signSessionToken(acc.employeeId);
    const res = NextResponse.json({
      sessionId: acc.employeeId,
      access: sanitizeAccessState(access),
    });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Sign-in failed." }, { status: 500 });
  }
}
