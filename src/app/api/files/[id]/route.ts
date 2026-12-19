import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase-server";
import { getSessionAccount } from "@/lib/server-auth";
import { mayOpenFile } from "@/lib/file-access";

const BUCKET = "portal-files";
const SAFE_ID = /^[A-Za-z0-9._-]+$/;

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const who = await getSessionAccount();
  if (!who) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!SAFE_ID.test(id)) {
    return NextResponse.json({ error: "Invalid file id." }, { status: 400 });
  }
  if (!(await mayOpenFile(id, who.account, who.access.profiles, false))) {
    return NextResponse.json({ error: "You don't have access to this file." }, { status: 403 });
  }
  try {
    const sb = getSupabaseAdmin();
    const { data, error } = await sb.storage.from(BUCKET).download(id);
    if (error || !data) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    const buf = Buffer.from(await data.arrayBuffer());
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": data.type || "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to read file." }, { status: 500 });
  }
}

export async function DELETE(_: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const who = await getSessionAccount();
  if (!who) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!SAFE_ID.test(id)) {
    return NextResponse.json({ error: "Invalid file id." }, { status: 400 });
  }
  if (!(await mayOpenFile(id, who.account, who.access.profiles, true))) {
    return NextResponse.json({ error: "You don't have access to this file." }, { status: 403 });
  }
  try {
    const sb = getSupabaseAdmin();
    await sb.storage.from(BUCKET).remove([id]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete file." }, { status: 500 });
  }
}
