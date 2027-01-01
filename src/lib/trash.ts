/** Deleted records wait in Trash for a few days so the Super Admin can bring them back. */
export const TRASH_DAYS = 2;

export type TrashItem = {
  id: string;
  /** Which screen it came from, shown to the person ("Lead", "Client", "Task"…). */
  kind: string;
  /** Short readable name, e.g. the client's name. */
  label: string;
  /** Which list of the store it belongs to ("leads", "clients"…). */
  list: string;
  record: unknown;
  /** Records that pointed at this one (so the links can be put back on restore). */
  links?: Record<string, string[]>;
  deletedAt: string; // ISO
  deletedBy: string;
};

export const isFresh = (t: TrashItem, nowMs = Date.now()) => nowMs - Date.parse(t.deletedAt) < TRASH_DAYS * 86_400_000;
export const daysLeft = (t: TrashItem, nowMs = Date.now()) => Math.max(0, Math.ceil((Date.parse(t.deletedAt) + TRASH_DAYS * 86_400_000 - nowMs) / 86_400_000));
export const newTrashId = () => `TR-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

type AnyState = Record<string, unknown> & { trash?: TrashItem[] };

/** Move records out of a list into Trash (one trash item per record). */
export function moveToTrash<S extends AnyState>(st: S, list: string, ids: string[], kind: string, labelOf: (r: never) => string, by: string): S {
  const cur = ((st[list] as { id: string }[] | undefined) ?? []);
  const set = new Set(ids);
  const gone = cur.filter((r) => set.has(r.id));
  if (!gone.length) return st;
  const at = new Date().toISOString();
  const items: TrashItem[] = gone.map((r) => ({ id: newTrashId(), kind, label: labelOf(r as never), list, record: r, deletedAt: at, deletedBy: by }));
  return { ...st, [list]: cur.filter((r) => !set.has(r.id)), trash: [...items, ...(st.trash ?? [])] };
}

/** Put a trashed record back at the top of its list. */
export function restoreFromTrash<S extends AnyState>(st: S, trashId: string): S {
  const item = (st.trash ?? []).find((t) => t.id === trashId);
  if (!item) return st;
  const cur = (st[item.list] as { id: string }[] | undefined) ?? [];
  const rec = item.record as { id: string };
  const list = cur.some((r) => r.id === rec.id) ? cur : [rec, ...cur];
  return { ...st, [item.list]: list, trash: (st.trash ?? []).filter((t) => t.id !== trashId) };
}
