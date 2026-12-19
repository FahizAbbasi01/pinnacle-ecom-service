/**
 * Client persistence helper: uses Supabase-backed /api/state/* routes when configured,
 * and falls back transparently to browser localStorage in sample mode.
 */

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
const canon = (x: unknown): string => JSON.stringify(x, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as Record<string, unknown>)[k]])) : v));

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
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: T | null };
    if (json.data != null) bases.set(storeKey, json.data);
    return json.data ?? null;
  } catch {
    return null;
  }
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
      try {
        const res = await fetch(`/api/state/${encodeURIComponent(storeKey)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(base === undefined ? { data } : { data, base }),
        });
        const json = (await res.json().catch(() => ({}))) as { data?: T; error?: string };
        if (json.data !== undefined) {
          if (latest.get(storeKey)?.data === data) {
            // Nothing new since this save: show the server's merged copy (includes other people's changes).
            bases.set(storeKey, json.data);
            apply?.(json.data, data);
          } else {
            // The person kept working: their next save is compared with what they sent, so only their own changes go.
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
