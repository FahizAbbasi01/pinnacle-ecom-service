/** Local-time date helpers. All app dates use "YYYY-MM-DD" and times "HH:MM". */

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function hm(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function minutesOf(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** "09:05" → "9:05 am" */
export function fmtTime(t?: string): string {
  if (!t) return "—";
  const [h, m] = t.split(":").map(Number);
  const ap = h >= 12 ? "pm" : "am";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ap}`;
}

export function fmtDate(s: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }): string {
  return parseYmd(s).toLocaleDateString("en-PK", opts);
}

export function addDays(s: string, n: number): string {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

/** Inclusive list of dates between two YYYY-MM-DD strings. */
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function monthDays(year: number, month0: number): string[] {
  const last = new Date(year, month0 + 1, 0).getDate();
  return Array.from({ length: last }, (_, i) => ymd(new Date(year, month0, i + 1)));
}

export function hoursBetween(a?: string, b?: string): number {
  if (!a || !b) return 0;
  return Math.max(0, (minutesOf(b) - minutesOf(a)) / 60);
}

export function fmtHours(h: number): string {
  if (!h) return "—";
  return `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, "0")}m`;
}

export function age(dob: string, now: Date): number {
  const b = parseYmd(dob);
  let a = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) a--;
  return a;
}

/** Date → "YYYY-MM-DDTHH:MM" (local). */
export function dt(d: Date): string {
  return `${ymd(d)}T${hm(d)}`;
}

/** "YYYY-MM-DDTHH:MM" → Date (local). */
export function parseDt(s: string): Date {
  const [date, time = "00:00"] = s.split("T");
  const d = parseYmd(date);
  const [h, m] = time.split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

/** "10 Dec, 2:30 pm" – drops the date when it is today. */
export function fmtDt(s: string, today?: string): string {
  const [date, time] = s.split("T");
  const t = fmtTime(time?.slice(0, 5));
  if (today && date === today) return `Today, ${t}`;
  return `${fmtDate(date, { day: "numeric", month: "short" })}, ${t}`;
}
