import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase-server";
import { getSessionAccount, sanitizeAccessState } from "@/lib/server-auth";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ remote: false, sessionId: null, access: null });
  }
  try {
    const s = await getSessionAccount();
    if (!s) return NextResponse.json({ remote: true, emptyStart: process.env.SAMPLE_START !== "true", sessionId: null, access: null });
    return NextResponse.json({
      remote: true,
      emptyStart: process.env.SAMPLE_START !== "true",
      sessionId: s.account.employeeId,
      access: sanitizeAccessState(s.access),
    });
  } catch {
    return NextResponse.json({ error: "Unable to verify session." }, { status: 500 });
  }
}
