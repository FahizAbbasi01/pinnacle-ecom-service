/**
 * Client persistence helper: uses Supabase-backed /api/state/* routes when configured,
 * and falls back transparently to browser localStorage in sample mode.
 */

import { idOf, isIdList } from "./record-id";

let remotePromise: Promise<boolean> | null = null;

export function checkRemoteMode(): Promise<boolean> {
  if (!remotePromise) {
    remotePromise = fetch("/api/health", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { remote: false }))
      .then((j: { remote?: boolean }) => Boolean(j?.remote))
      .catch(() => false);
  }
  return remotePromise;
}

/** What the server last gave each store – sent with every save so only real changes are applied. */
const bases = new Map<string, unknown>();
const etags = new Map<string, string>();
/** The tag of the exact copy kept in `bases` (the server uses it to see that nobody saved in between). */
const baseTags = new Map<string, string>();
/** Stores the server told us are genuinely empty (never saved). Only these may be saved without a base copy. */
const knownEmpty = new Set<string>();
const canon = (x: unknown): string => JSON.stringify(x, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]])) : v));

type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec => !!x && typeof x === "object" && !Array.isArray(x);

/**
 * Work out what really changed between the copy the server gave us (`base`) and ours (`data`), so a save sends
 * only the changed records instead of the whole store (the CRM alone is about 1 MB). Lists of records are cut down
 * to the changed, new and removed records (plus the first record, which tells the server where new ones go).
 */
export function diffForSave(base: unknown, data: unknown): { base: unknown; data: unknown } {
  if (!isRec(base) || !isRec(data)) return { base, data };
  const b: Rec = {}, d: Rec = {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(data)])) {
    const bv = base[k], dv = data[k];
    if (canon(bv) === canon(dv)) continue; // not changed: leave it out of both
    const bothLists = Array.isArray(dv) && isIdList(dv) && (bv === undefined || (Array.isArray(bv) && (bv.length === 0 || isIdList(bv))));
    if (bothLists) {
      const old = new Map(((bv as Rec[] | undefined) ?? []).map((x) => [idOf(x)!, x]));
      const now = new Map((dv as Rec[]).map((x) => [idOf(x)!, x]));
      const dd = (dv as Rec[]).filter((x, i) => i === 0 || !old.has(idOf(x)!) || canon(old.get(idOf(x)!)) !== canon(x));
      const ids = new Set(dd.map((x) => idOf(x)!));
      d[k] = dd;
      b[k] = ((bv as Rec[] | undefined) ?? []).filter((x) => ids.has(idOf(x)!) || !now.has(idOf(x)!));
    } else {
      if (k in base) b[k] = bv;
      if (k in data) d[k] = dv;
    }
  }
  return { base: b, data: d };
}

export async function loadStoreState<T>(storeKey: string, localKey: string, remote: boolean): Promise<T | null> {
  if (!remote) {
    try {
      const raw = localStorage.getItem(localKey);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
  try {
    const res = await fetch(`/api/state/${encodeURIComponent(storeKey)}`, { cache: "no-store" });
    if (!res.ok) return null; // load failed: NOT the same as "empty" – nothing may be saved from this screen yet
    const json = (await res.json()) as { data?: T | null };
    if (json.data == null) knownEmpty.add(storeKey);
    const tag = res.headers.get("ETag");
    if (json.data != null) { bases.set(storeKey, json.data); if (tag) baseTags.set(storeKey, tag); else baseTags.delete(storeKey); }
    if (tag) etags.set(storeKey, tag);
    return json.data ?? null;
  } catch {
    return null;
  }
}

/** One shared, tiny check for all stores: when each last changed. Asked once per round, not once per store. */
let stampsAsk: { at: number; p: Promise<{ who: string; stamps: Record<string, string> } | null> } | null = null;
function askStamps() {
  if (stampsAsk && Date.now() - stampsAsk.at < 5000) return stampsAsk.p;
  const p = fetch("/api/state/stamps", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<{ who: string; stamps: Record<string, string> }>) : null))
    .catch(() => null);
  stampsAsk = { at: Date.now(), p };
  return p;
}

/** When did the person last touch the screen? A quiet screen is checked less often. */
let lastActive = Date.now();
if (typeof window !== "undefined") {
  const touch = () => { lastActive = Date.now(); };
  for (const ev of ["pointerdown", "keydown", "scroll", "touchstart"]) window.addEventListener(ev, touch, { passive: true, capture: true });
}
const IDLE_AFTER = 3 * 60_000; // after 3 quiet minutes…
const IDLE_EVERY = 5 * 60_000; // …look only every 5 minutes

/**
 * Keep a store fresh: look from time to time and, when someone else has changed the data and this person
 * has no save waiting, hand the new copy to `onChange` so the screen updates without a manual refresh.
 * The look is one tiny shared request for all stores; a store is downloaded only when it really changed.
 * Returns an unsubscribe function. Does nothing in sample (local) mode.
 */
export function subscribeStoreState<T>(storeKey: string, remote: boolean, onChange: (data: T) => void, everyMs = 90_000): () => void {
  if (!remote || typeof window === "undefined") return () => {};
  let stopped = false;
  let inFlight = false;
  let lastLook = 0;
  const tick = async (forced = false) => {
    if (stopped || inFlight) return;
    if (document.visibilityState === "hidden") return; // don't look at a hidden tab
    if (timers.has(storeKey)) return; // a local save is pending – don't overwrite the person's work
    // A quiet screen only needs a look every few minutes (coming back to the tab always looks at once).
    if (!forced && Date.now() - lastActive > IDLE_AFTER && Date.now() - lastLook < IDLE_EVERY) return;
    inFlight = true;
    lastLook = Date.now();
    try {
      const tag = etags.get(storeKey);
      // First the shared tiny check: if this store's stamp is the one we already hold, there is nothing to download.
      if (storeKey !== "access") {
        const s = await askStamps();
        const st = s?.stamps[storeKey];
        if (s && st && tag === `"${st}.${s.who}"`) return;
      }
      const res = await fetch(`/api/state/${encodeURIComponent(storeKey)}`, { cache: "no-store", headers: tag ? { "If-None-Match": tag } : {} });
      if (res.status === 304) return; // nothing changed – no data was sent
      if (!res.ok) return;
      const newTag = res.headers.get("ETag");
      const json = (await res.json()) as { data?: T | null };
      if (stopped || json.data == null) return;
      if (newTag) etags.set(storeKey, newTag);
      if (timers.has(storeKey)) return; // the person started editing while we fetched
      const base = bases.get(storeKey);
      if (base !== undefined && canon(base) === canon(json.data)) { if (newTag) baseTags.set(storeKey, newTag); return; } // nothing new
      bases.set(storeKey, json.data);
      if (newTag) baseTags.set(storeKey, newTag); else baseTags.delete(storeKey);
      onChange(json.data);
    } catch {
      /* offline – try again next time */
    } finally {
      inFlight = false;
    }
  };
  const interval = setInterval(() => void tick(), everyMs);
  const onFocus = () => { void tick(true); };
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onFocus);
  return () => {
    stopped = true;
    clearInterval(interval);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onFocus);
  };
}

/** Shown to the person when the server refused a change (e.g. no permission). */
export function announceSaveProblem(text: string) {
  try { window.dispatchEvent(new CustomEvent("pinnacle:save-problem", { detail: text })); } catch {}
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
/** The newest copy of each store waiting to be saved (a retry always sends the newest). */
const latest = new Map<string, { data: unknown; apply?: (server: never, sent: never) => void }>();

/**
 * Save a store. On the live portal the server merges this person's changes with everyone else's and
 * sends back the result; `apply` puts that result on screen (only if nothing changed in the meantime).
 */
export function persistStoreState<T>(storeKey: string, localKey: string, data: T, remote: boolean, apply?: (server: T, sent: T) => void, attempt = 0): void {
  if (!remote) {
    try {
      localStorage.setItem(localKey, JSON.stringify(data));
    } catch {}
    return;
  }
  latest.set(storeKey, { data, apply: apply as never });
  const prev = timers.get(storeKey);
  if (prev) clearTimeout(prev);
  const retry = () => {
    const l = latest.get(storeKey);
    if (l) persistStoreState(storeKey, localKey, l.data as T, remote, l.apply as typeof apply, attempt + 1);
  };
  timers.set(
    storeKey,
    setTimeout(async () => {
      timers.delete(storeKey);
      if (latest.get(storeKey)?.data !== data) return; // a newer save is on its way
      const base = bases.get(storeKey);
      if (base !== undefined && canon(base) === canon(data)) return; // nothing new to save
      // We never received the server's copy (the load failed) and the server did not say it is empty: saving now would
      // overwrite real data with an empty screen. Do nothing; the next check brings the real data in.
      if (base === undefined && !knownEmpty.has(storeKey) && storeKey !== "access") return; // (roles & logins arrive with the sign-in check, and the server guards them itself)
      try {
        etags.delete(storeKey); // our own save changes the server copy – the answer below brings the new tag
        // Send only what changed (not the whole store), and the tag of the copy this save starts from.
        const delta = base !== undefined && storeKey !== "access";
        const parts = delta ? diffForSave(base, data) : null;
        const res = await fetch(`/api/state/${encodeURIComponent(storeKey)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parts ? { data: parts.data, base: parts.base, delta: true, tag: baseTags.get(storeKey) } : base === undefined ? { data } : { data, base }),
        });
        const json = (await res.json().catch(() => ({}))) as { data?: T; error?: string; same?: boolean; etag?: string };
        if (json.same) {
          // Nobody else saved in between: what is on the screen is already the saved copy.
          bases.set(storeKey, data);
          if (json.etag) { etags.set(storeKey, json.etag); baseTags.set(storeKey, json.etag); }
        } else if (json.data !== undefined) {
          baseTags.delete(storeKey);
          if (latest.get(storeKey)?.data === data) {
            // Nothing new since this save: show the server's merged copy (includes other people's changes).
            bases.set(storeKey, json.data);
            if (json.etag) { etags.set(storeKey, json.etag); baseTags.set(storeKey, json.etag); }
            apply?.(json.data, data);
          } else {
            // The person kept working: their next save is compared with what they sent, so only their own changes go.
            // (No tag is kept, so the next answer brings the full, merged copy.)
            bases.set(storeKey, data);
          }
        }
        if (res.status === 403) announceSaveProblem(json.error ?? "You don't have permission for that change. It was not saved.");
        else if (!res.ok && attempt < 4) setTimeout(retry, 2000 * (attempt + 1));
        else if (!res.ok) announceSaveProblem("Could not save your last change. Check your internet and try again.");
      } catch {
        if (attempt < 4) setTimeout(retry, 2000 * (attempt + 1));
        else announceSaveProblem("Could not save your last change. Check your internet and try again.");
      }
    }, 300),
  );
}

export async function resetStoreState(storeKey: string, localKey: string, remote: boolean): Promise<void> {
  if (!remote) {
    try {
      localStorage.removeItem(localKey);
    } catch {}
    return;
  }
  const prev = timers.get(storeKey);
  if (prev) {
    clearTimeout(prev);
    timers.delete(storeKey);
  }
  try {
    await fetch(`/api/state/${encodeURIComponent(storeKey)}`, { method: "DELETE" });
  } catch {}
}

/** True while a save is waiting its turn (used for the button spinner). */
export function hasPendingSaves(): boolean {
  return timers.size > 0;
}
