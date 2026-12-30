/**
 * BACKUPS (server only)
 * Nightly snapshot of the whole portal (all modules + audit log) written to Cloudflare R2,
 * a separate cloud from Supabase. Daily copies are kept 90 days; the copy taken on the 1st
 * of each month is kept 7 years (the longest retention in the Data Retention policy).
 * Uploaded files (CNICs, receipts…) are copied to R2 once – they never change.
 */
import { gzipSync, gunzipSync } from "zlib";
import { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSupabaseAdmin, isSupabaseConfigured, readStore, unpackData, writeStore } from "./supabase-server";

export const DAILY_KEEP_DAYS = 90;
export const MONTHLY_KEEP_YEARS = 7;
const STATUS_KEY = "system_backups";
const FILE_BUCKET = "portal-files";

export type BackupEntry = { at: string; ok: boolean; key?: string; bytes?: number; files?: number; error?: string; by: string };
export type BackupStatus = { history: BackupEntry[] };

export function isR2Configured(): boolean {
  return Boolean(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);
}
const bucket = () => process.env.R2_BUCKET || "pinnacle-backups";

let client: S3Client | null = null;
function r2(): S3Client {
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
    });
  }
  return client;
}

/** Pakistan date (UTC+5) for file names, so the 2 AM backup is named for the right day. */
export function pkDate(d = new Date()): string {
  return new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}

/** Everything in the database as one object. */
export async function buildSnapshot(): Promise<Record<string, unknown>> {
  const sb = getSupabaseAdmin();
  const { data: state, error } = await sb.from("portal_state").select("key, data, updated_by, updated_at");
  if (error) throw error;
  const audit: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error: e } = await sb.from("portal_audit_logs").select("*").order("id").range(from, from + 999);
    if (e) throw e;
    audit.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  // Big stores are kept compressed in the database; the backup holds them as plain, readable data.
  const stores = (state ?? []).map((r) => ({ ...r, data: unpackData(r.data) }));
  return { format: "pinnacle-backup-1", createdAt: new Date().toISOString(), stores, audit };
}

async function listKeys(prefix: string): Promise<{ key: string; size: number; at: string }[]> {
  const out: { key: string; size: number; at: string }[] = [];
  let token: string | undefined;
  do {
    const res = await r2().send(new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token }));
    for (const o of res.Contents ?? []) out.push({ key: o.Key!, size: o.Size ?? 0, at: o.LastModified?.toISOString() ?? "" });
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return out;
}

/** Copy uploaded files that are not in R2 yet. Returns how many were copied. */
async function copyFiles(): Promise<number> {
  const sb = getSupabaseAdmin();
  const have = new Set((await listKeys("files/")).map((x) => x.key.slice(6)));
  let copied = 0;
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await sb.storage.from(FILE_BUCKET).list("", { limit: 100, offset });
    if (error) throw error;
    for (const f of data ?? []) {
      if (!f.id || have.has(f.name)) continue;
      const { data: blob } = await sb.storage.from(FILE_BUCKET).download(f.name);
      if (!blob) continue;
      await r2().send(new PutObjectCommand({ Bucket: bucket(), Key: `files/${f.name}`, Body: Buffer.from(await blob.arrayBuffer()), ContentType: blob.type || undefined }));
      copied++;
    }
    if (!data || data.length < 100) break;
  }
  return copied;
}

/** Delete daily copies older than 90 days and monthly copies older than 7 years. */
async function prune(today: string): Promise<void> {
  const cut = (days: number) => new Date(Date.parse(today) - days * 86400_000).toISOString().slice(0, 10);
  const dailyCut = cut(DAILY_KEEP_DAYS);
  const monthlyCut = cut(MONTHLY_KEEP_YEARS * 365);
  const old = [
    ...(await listKeys("daily/")).filter((x) => x.key.slice(6, 16) < dailyCut),
    ...(await listKeys("monthly/")).filter((x) => `${x.key.slice(8, 15)}-01` < monthlyCut),
  ];
  for (let i = 0; i < old.length; i += 1000) {
    await r2().send(new DeleteObjectsCommand({ Bucket: bucket(), Delete: { Objects: old.slice(i, i + 1000).map((x) => ({ Key: x.key })) } }));
  }
}

async function record(entry: BackupEntry): Promise<void> {
  const s = (await readStore<BackupStatus>(STATUS_KEY)) ?? { history: [] };
  await writeStore(STATUS_KEY, { history: [entry, ...s.history].slice(0, 200) }, entry.by);
}

/** Tell the Super Admin in the portal bell (failures only). */
async function alertSA(text: string): Promise<void> {
  try {
    type Office = { notifications?: unknown[]; [k: string]: unknown };
    const office = await readStore<Office>("office");
    if (!office) return;
    const n = { id: `NB${Date.now().toString(36)}`, to: "role:superadmin", text, href: "/settings/backups", kind: "info", at: new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 16), readBy: [] };
    await writeStore("office", { ...office, notifications: [n, ...(office.notifications ?? [])].slice(0, 300) }, "system");
  } catch {}
}

export async function runBackup(by: string): Promise<BackupEntry> {
  const at = new Date().toISOString();
  try {
    if (!isSupabaseConfigured()) throw new Error("Supabase is not configured.");
    if (!isR2Configured()) throw new Error("Cloudflare R2 keys are not set in Vercel.");
    const day = pkDate();
    const body = gzipSync(Buffer.from(JSON.stringify(await buildSnapshot())));
    const key = `daily/${day}.json.gz`;
    await r2().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: "application/gzip" }));
    if (day.endsWith("-01")) await r2().send(new PutObjectCommand({ Bucket: bucket(), Key: `monthly/${day.slice(0, 7)}.json.gz`, Body: body, ContentType: "application/gzip" }));
    const files = await copyFiles();
    await prune(day);
    const entry: BackupEntry = { at, ok: true, key, bytes: body.length, files, by };
    await record(entry);
    return entry;
  } catch (e) {
    const entry: BackupEntry = { at, ok: false, error: e instanceof Error ? e.message : "Backup failed", by };
    try { await record(entry); } catch {}
    await alertSA(`Backup FAILED: ${entry.error}`);
    return entry;
  }
}

export async function backupStatus() {
  const status = isSupabaseConfigured() ? ((await readStore<BackupStatus>(STATUS_KEY)) ?? { history: [] }) : { history: [] };
  let copies: { daily: { key: string; size: number; at: string }[]; monthly: { key: string; size: number; at: string }[]; files: number } | null = null;
  if (isR2Configured()) {
    try {
      const [daily, monthly, files] = await Promise.all([listKeys("daily/"), listKeys("monthly/"), listKeys("files/")]);
      copies = { daily: daily.sort((a, b) => b.key.localeCompare(a.key)), monthly: monthly.sort((a, b) => b.key.localeCompare(a.key)), files: files.length };
    } catch { copies = null; }
  }
  return { supabase: isSupabaseConfigured(), r2: isR2Configured(), history: status.history, copies, keepDays: DAILY_KEEP_DAYS, keepYears: MONTHLY_KEEP_YEARS };
}

/** Read one stored backup (unzipped JSON text). */
export async function readBackup(key: string): Promise<string> {
  if (!/^(daily|monthly)\/[\d-]+\.json\.gz$/.test(key)) throw new Error("Bad key");
  await r2().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
  const res = await r2().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  const buf = Buffer.from(await res.Body!.transformToByteArray());
  return gunzipSync(buf).toString("utf8");
}
