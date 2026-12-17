import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase-server";
import { ensureAccessState, getSessionEmployeeId } from "@/lib/server-auth";

const BUCKET = "portal-files";
const SAFE_ID = /^[A-Za-z0-9._-]+$/;

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }
  const employeeId = await getSessionEmployeeId();
  if (!employeeId) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const access = await ensureAccessState();
  const acc = access.accounts[employeeId];
  if (!acc || acc.suspended) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!SAFE_ID.test(id)) {
    return NextResponse.json({ error: "Invalid file id." }, { status: 400 });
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
  const employeeId = await getSessionEmployeeId();
  if (!employeeId) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const access = await ensureAccessState();
  const acc = access.accounts[employeeId];
  if (!acc || acc.suspended) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const { id } = await context.params;
  if (!SAFE_ID.test(id)) {
    return NextResponse.json({ error: "Invalid file id." }, { status: 400 });
  }
  try {
    const sb = getSupabaseAdmin();
    await sb.storage.from(BUCKET).remove([id]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete file." }, { status: 500 });
  }
}
