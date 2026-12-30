/** Shared by the browser and the server: how records in a list are told apart. */
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x);

/** The id used to match records between saves. */
export function idOf(x: unknown): string | undefined {
  if (!isObj(x)) return undefined;
  // Attendance punches have no id of their own: one per employee per day.
  if (x.id === undefined && typeof x.employeeId === "string" && typeof x.date === "string") return `${x.employeeId}|${x.date}`;
  const id = x.id ?? x.code ?? x.month ?? x.employeeId;
  return typeof id === "string" || typeof id === "number" ? String(id) : undefined;
}

/** A list of records that each have their own, unique id (so they can be merged one by one). */
export const isIdList = (a: unknown): a is Obj[] => {
  if (!Array.isArray(a) || a.length === 0) return false;
  const ids = a.map(idOf);
  return ids.every((x) => x !== undefined) && new Set(ids).size === ids.length;
};
