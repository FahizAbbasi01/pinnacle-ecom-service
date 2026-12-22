export function pkr(n: number): string {
  return "Rs " + Math.round(n).toLocaleString("en-PK");
}

/**
 * Short PKR for compact stat tiles. Shows the exact amount (e.g. Rs 1,781) so figures
 * always match the real recorded values; only millions are shortened (e.g. Rs 4.85M).
 */
export function pkrShort(n: number): string {
  if (Math.abs(n) >= 1_000_000) return "Rs " + (n / 1_000_000).toFixed(2).replace(/\.?0+$/, "") + "M";
  return pkr(n);
}

export function time(d: Date): string {
  return d.toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
}

export function dateShort(d: Date): string {
  return d.toLocaleDateString("en-PK", { day: "numeric", month: "short" });
}

/** "in 1h 20m", "3h 05m overdue", "in 2 days". */
export function countdown(due: Date, now: Date): { text: string; overdue: boolean } {
  const diff = due.getTime() - now.getTime();
  const overdue = diff < 0;
  const mins = Math.round(Math.abs(diff) / 60000);
  let span: string;
  if (mins < 60) span = `${mins}m`;
  else if (mins < 60 * 24) span = `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
  else span = `${Math.round(mins / 1440)} day${Math.round(mins / 1440) === 1 ? "" : "s"}`;
  return { text: overdue ? `${span} overdue` : `in ${span}`, overdue };
}

export function initials(name: string): string {
  return name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}

export function greeting(now: Date): string {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
