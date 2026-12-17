import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase-server";
import { ensureAccessState, getSessionEmployeeId, sanitizeAccessState } from "@/lib/server-auth";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ remote: false, sessionId: null, access: null });
  }
  try {
    const employeeId = await getSessionEmployeeId();
    if (!employeeId) {
      return NextResponse.json({ remote: true, sessionId: null, access: null });
    }
    const access = await ensureAccessState();
    const acc = access.accounts[employeeId];
    if (!acc || acc.suspended) {
      return NextResponse.json({ remote: true, sessionId: null, access: null });
    }
    return NextResponse.json({
      remote: true,
      sessionId: employeeId,
      access: sanitizeAccessState(access),
    });
  } catch {
    return NextResponse.json({ error: "Unable to verify session." }, { status: 500 });
  }
}
