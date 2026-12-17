import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getSupabaseAdmin(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase environment variables are not configured.");
  }
  if (!cached) {
    cached = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return cached;
}

export async function readStore<T>(key: string): Promise<T | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("portal_state")
    .select("data")
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  return (data?.data as T | undefined) ?? null;
}

export async function writeStore<T>(key: string, data: T, updatedBy?: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from("portal_state").upsert(
    {
      key,
      data,
      updated_by: updatedBy ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "key" },
  );
  if (error) throw error;
}

export async function deleteStore(key: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from("portal_state").delete().eq("key", key);
  if (error) throw error;
}

export async function appendAudit(actorId: string | null, area: string, action: string, detail?: string): Promise<void> {
  try {
    const sb = getSupabaseAdmin();
    await sb.from("portal_audit_logs").insert({
      actor_id: actorId,
      area,
      action,
      detail: detail ?? null,
    });
  } catch {
    // Non-blocking audit insert
  }
}
