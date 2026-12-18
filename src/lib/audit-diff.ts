/**
 * Works out which records changed between two saves of a module, so the audit log can
 * keep old and new values for each one (financial and settings modules).
 */
export type Change = { collection: string; recordId: string; action: "create" | "update" | "archive"; old: unknown; new: unknown };

const MAX_JSON = 6000;
const trim = (v: unknown) => {
  if (v === undefined) return null;
  const s = JSON.stringify(v);
  return s.length > MAX_JSON ? { truncated: true, preview: s.slice(0, MAX_JSON) } : v;
};
const idOf = (x: unknown): string | undefined => {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>;
  const id = o.id ?? o.code ?? o.month ?? o.employeeId;
  return typeof id === "string" || typeof id === "number" ? String(id) : undefined;
};

export function diffState(before: unknown, after: unknown, limit = 60): Change[] {
  const out: Change[] = [];
  if (!after || typeof after !== "object") return out;
  const b = (before && typeof before === "object" ? before : {}) as Record<string, unknown>;
  const a = after as Record<string, unknown>;
  for (const key of Object.keys(a)) {
    const nv = a[key];
    const ov = b[key];
    if (JSON.stringify(nv) === JSON.stringify(ov)) continue;
    if (Array.isArray(nv) && nv.every((x) => idOf(x))) {
      const oldMap = new Map((Array.isArray(ov) ? ov : []).map((x) => [idOf(x)!, x]));
      const newMap = new Map(nv.map((x) => [idOf(x)!, x]));
      for (const [id, x] of newMap) {
        const o = oldMap.get(id);
        if (!o) out.push({ collection: key, recordId: id, action: "create", old: null, new: trim(x) });
        else if (JSON.stringify(o) !== JSON.stringify(x)) out.push({ collection: key, recordId: id, action: "update", old: trim(o), new: trim(x) });
      }
      for (const [id, o] of oldMap) if (!newMap.has(id)) out.push({ collection: key, recordId: id, action: "archive", old: trim(o), new: null });
    } else {
      out.push({ collection: key, recordId: key, action: "update", old: trim(ov), new: trim(nv) });
    }
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}
