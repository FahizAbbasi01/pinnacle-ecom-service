import { NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase-server";
import { ensureAccessState, getSessionEmployeeId } from "@/lib/server-auth";

const BUCKET = "portal-files";
const MAX_BYTES = 1.1 * 1024 * 1024; // 1 MB per file (see src/lib/upload-limits.ts)
const SAFE_ID = /^[A-Za-z0-9._-]+$/;

export async function POST(req: Request) {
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
  try {
    const form = await req.formData();
    const id = String(form.get("id") ?? "");
    const file = form.get("file");
    if (!SAFE_ID.test(id) || !(file instanceof Blob)) {
      return NextResponse.json({ error: "Invalid file upload." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File is over 1 MB. Compress it and try again." }, { status: 413 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    const sb = getSupabaseAdmin();
    const { error } = await sb.storage.from(BUCKET).upload(id, buf, {
      contentType: file.type || "application/octet-stream",
      upsert: true,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true, id });
  } catch {
    return NextResponse.json({ error: "Failed to upload file." }, { status: 500 });
  }
}
