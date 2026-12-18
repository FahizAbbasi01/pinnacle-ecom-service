import { NextResponse } from "next/server";
import { runBackup } from "@/lib/backup-server";

/** Vercel Cron: every night at 2:00 AM Pakistan time (21:00 UTC). */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  // Without CRON_SECRET anyone could start a backup – refuse in production.
  if (!secret && process.env.NODE_ENV === "production") return NextResponse.json({ error: "Set CRON_SECRET in Vercel." }, { status: 503 });
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const entry = await runBackup("system");
  return NextResponse.json(entry, { status: entry.ok ? 200 : 500 });
}
