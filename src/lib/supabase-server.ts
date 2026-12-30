import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { gunzipSync, gzipSync } from "node:zlib";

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

/**
 * Big stores are kept compressed in the database ({ __z: 1, z: base64 of gzip }), so every read sends about
 * 10 times less data out of Supabase (its free plan counts that data). Small stores stay readable as they are.
 */
const PACK_OVER = 20_000;
type Packed = { __z: 1; z: string };
const isPacked = (x: unknown): x is Packed => !!x && typeof x === "object" && (x as Packed).__z === 1 && typeof (x as Packed).z === "string";
export function packData(data: unknown): unknown {
  const text = JSON.stringify(data);
  if (text.length < PACK_OVER) return data;
  return { __z: 1, z: gzipSync(text, { level: 6 }).toString("base64") } satisfies Packed;
}
export function unpackData<T>(data: unknown): T | null {
  if (data === undefined || data === null) return null;
  if (isPacked(data)) return JSON.parse(gunzipSync(Buffer.from(data.z, "base64")).toString("utf8")) as T;
  return data as T;
}

export async function readStore<T>(key: string): Promise<T | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("portal_state")
    .select("data")
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  return unpackData<T>(data?.data);
}

/** Read a store together with its version (last saved time), for safe compare-and-save. */
/** Only the 'last changed' stamp of a store – tiny, so a 'has anything changed?' check costs almost no data. */
export async function readStoreStamp(key: string): Promise<string | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("portal_state").select("updated_at").eq("key", key).maybeSingle();
  if (error) throw error;
  return (data?.updated_at as string | undefined) ?? null;
}

/** The 'last changed' stamps of several stores in one tiny request. */
export async function readStoreStamps(keys: string[]): Promise<Record<string, string>> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("portal_state").select("key, updated_at").in("key", keys);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((r) => [r.key as string, r.updated_at as string]));
}

export async function readStoreVersioned<T>(key: string): Promise<{ data: T | null; version: string | null }> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from("portal_state").select("data, updated_at").eq("key", key).maybeSingle();
  if (error) throw error;
  return { data: unpackData<T>(data?.data), version: (data?.updated_at as string | undefined) ?? null };
}

/**
 * Read a store that is needed on every request (who is signed in, who is in which department). A tiny
 * 'last changed' check decides whether the copy kept in memory is still current, so the data itself is
 * only read from the database when it really changed.
 */
const memo = new Map<string, { stamp: string; data: unknown }>();
export async function readStoreCached<T>(key: string): Promise<T | null> {
  const stamp = await readStoreStamp(key);
  if (!stamp) { memo.delete(key); return null; }
  const hit = memo.get(key);
  if (hit && hit.stamp === stamp) return structuredClone(hit.data) as T;
  const { data, version } = await readStoreVersioned<T>(key);
  if (data !== null && version) memo.set(key, { stamp: version, data: structuredClone(data) });
  return data;
}

/**
 * Save only if nobody else saved since `version` was read. Returns false when someone else was faster
 * (the caller then reads again, merges again and retries).
 */
export async function writeStoreIf<T>(key: string, data: T, version: string | null, updatedBy?: string): Promise<boolean> {
  return (await writeStoreIfStamp(key, data, version, updatedBy)) !== null;
}

/** Same as writeStoreIf, but returns the new 'last changed' stamp (null when someone else saved first). */
export async function writeStoreIfStamp<T>(key: string, data: T, version: string | null, updatedBy?: string): Promise<string | null> {
  const sb = getSupabaseAdmin();
  const row = { key, data: packData(data), updated_by: updatedBy ?? null, updated_at: new Date().toISOString() };
  if (version === null) {
    const { data: made, error } = await sb.from("portal_state").insert(row).select("updated_at");
    if (error) { if ((error as { code?: string }).code === "23505") return null; throw error; }
    return (made?.[0]?.updated_at as string | undefined) ?? row.updated_at;
  }
  const { data: done, error } = await sb.from("portal_state").update(row).eq("key", key).eq("updated_at", version).select("updated_at");
  if (error) throw error;
  return (done ?? []).length > 0 ? ((done![0].updated_at as string | undefined) ?? row.updated_at) : null;
}

export async function writeStore<T>(key: string, data: T, updatedBy?: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from("portal_state").upsert(
    {
      key,
      data: packData(data),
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

export type AuditExtra = { recordId?: string; old?: unknown; new?: unknown; ip?: string | null };

export async function appendAudit(actorId: string | null, area: string, action: string, detail?: string, extra?: AuditExtra): Promise<void> {
  try {
    const sb = getSupabaseAdmin();
    const base = { actor_id: actorId, area, action, detail: detail ?? null };
    const full = extra ? { ...base, record_id: extra.recordId ?? null, old_values: extra.old ?? null, new_values: extra.new ?? null, ip_address: extra.ip ?? null } : base;
    const { error } = await sb.from("portal_audit_logs").insert(full);
    // Older databases without the new columns: keep at least the basic entry.
    if (error && extra) await sb.from("portal_audit_logs").insert({ ...base, detail: `${detail ?? ""} [${extra.recordId ?? ""}]` });
  } catch {
    // Non-blocking audit insert
  }
}
