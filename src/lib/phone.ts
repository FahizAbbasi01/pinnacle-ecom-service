/** Two numbers are the same if their last 10 digits match (0333-7891494 = 03337891494 = +92 333 7891494). */
export function phoneKey(p: string | undefined | null): string {
  const d = (p ?? "").replace(/\D/g, "");
  return d.length > 10 ? d.slice(-10) : d;
}
export const samePhone = (a?: string | null, b?: string | null) => !!phoneKey(a) && phoneKey(a) === phoneKey(b);
