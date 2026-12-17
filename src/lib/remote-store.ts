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
    return json.data ?? null;
  } catch {
    return null;
  }
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

export function persistStoreState<T>(storeKey: string, localKey: string, data: T, remote: boolean): void {
  if (!remote) {
    try {
      localStorage.setItem(localKey, JSON.stringify(data));
    } catch {}
    return;
  }
  const prev = timers.get(storeKey);
  if (prev) clearTimeout(prev);
  timers.set(
    storeKey,
    setTimeout(() => {
      timers.delete(storeKey);
      fetch(`/api/state/${encodeURIComponent(storeKey)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data }),
      }).catch(() => {});
    }, 200),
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
