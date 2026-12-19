import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase-server";

/** Shows whether the database keys work. No data is returned, only "ok" or the error message. */
export async function GET() {
  const remote = isSupabaseConfigured();
  if (!remote) return NextResponse.json({ remote });
  try {
    const { error } = await getSupabaseAdmin().from("portal_state").select("key", { count: "exact", head: true });
    return NextResponse.json({ remote, database: error ? `error: ${error.message}` : "ok", email: Boolean(process.env.RESEND_API_KEY), superAdminEmail: Boolean(process.env.SUPER_ADMIN_EMAIL), emptyStart: process.env.SAMPLE_START !== "true" });
  } catch (e) {
    return NextResponse.json({ remote, database: `error: ${e instanceof Error ? e.message : "unknown"}` });
  }
}
