import { NextResponse } from "next/server";
import { isSupabaseConfigured, readStoreStamps } from "@/lib/supabase-server";
import { whoHash } from "@/lib/server-policy";
import { viewerFor } from "@/lib/viewer";

const KEYS = ["office", "hr", "crm", "requests", "billing", "payroll", "ops"];

/**
 * One tiny answer for all stores: when each one last changed, and a tag for who is asking. The browser compares this
 * with the copies it holds and downloads only the stores that really changed (instead of asking each store every minute).
 */
export async function GET() {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  try {
    const who = await viewerFor();
    if (!who) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    const stamps = await readStoreStamps(KEYS);
    return NextResponse.json({ who: whoHash(who.viewer), stamps }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Failed to load." }, { status: 500 });
  }
}
