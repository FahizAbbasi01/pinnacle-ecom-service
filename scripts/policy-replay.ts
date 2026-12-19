/* Replays recorded saves through the server policy (dev check, not part of the app). */
import { readFileSync } from "fs";
import { makeViewer, merge3, redact, guard } from "../src/lib/server-policy";
import { defaultAccounts, defaultProfiles, migrateAccess } from "../src/lib/access";

const STORE: Record<string, string> = { "pinnacle.office.v1": "office", "pinnacle.hr.v2": "hr", "pinnacle.crm.v4": "crm", "pinnacle.requests.v2": "requests", "pinnacle.billing.v2": "billing", "pinnacle.payroll.v3": "payroll", "pinnacle.ops.v1": "ops" };
const canon = (x: unknown): string => JSON.stringify(x, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, (v as any)[k]])) : v));
const same = (a: unknown, b: unknown) => canon(a) === canon(b);
let pass = 0, blocked = 0, lost = 0;
for (const file of process.argv.slice(2)) {
  const log = JSON.parse(readFileSync(file, "utf8")) as { key: string; prev: string | null; next: string; who: string | null }[];
  let access = { profiles: defaultProfiles(), accounts: defaultAccounts(), log: [] as unknown[], version: 0 } as any;
  let hr: any = null;
  for (const e of log) {
    if (e.key === "pinnacle.access.v1") { access = migrateAccess(JSON.parse(e.next)); continue; }
    const store = STORE[e.key]; if (!store) continue;
    const next = JSON.parse(e.next);
    if (store === "hr") hr = next;
    if (!e.prev || !e.who) continue;
    const prev = JSON.parse(e.prev);
    const acc = access.accounts[e.who]; if (!acc) continue;
    const dept = (hr?.employees ?? []).find((x: any) => x.id === e.who)?.department;
    const v = makeViewer(acc, access.profiles, dept);
    const base = redact(store, prev, v), incoming = redact(store, next, v);
    const { value, changes } = merge3(base, incoming, prev);
    const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
    const err = guard(store, changes, v, { today });
    if (err) { blocked++; console.log(`BLOCKED ${file.split("/").pop()} ${e.who}(${acc.profileId}) ${store}: ${err}`, changes.map((c) => `${c.action} ${c.key}/${c.id ?? ""} [${c.fields.join(",")}]`).slice(0, 6).join(" | ")); continue; }
    if (!same(value, next)) {
      lost++;
      const keys = Object.keys(next).filter((k) => !same((value as any)[k], next[k]));
      console.log(`MISMATCH ${file.split("/").pop()} ${e.who} ${store}: ${keys.join(",")}`);
      continue;
    }
    pass++;
  }
}
console.log({ pass, blocked, lost });
