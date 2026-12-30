import crypto from "crypto";
import { cookies } from "next/headers";
import {
  ACCESS_VERSION, DEMO_PASSWORD, defaultAccounts, defaultProfiles, migrateAccess,
  type Account, type AccessLog, type Profile,
} from "./access";
import { readStore, readStoreCached, writeStore } from "./supabase-server";

export const SESSION_COOKIE = "pinnacle_session";
const pwTag = (hash: string) => crypto.createHash("sha256").update(hash).digest("base64url").slice(0, 16);
const MASK = "********";
export const SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours – sign in again each working day

export type AccessState = {
  profiles: Profile[];
  accounts: Record<string, Account>;
  log: AccessLog[];
  version?: number;
};

function secretKey(): Buffer {
  const raw = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "local-ephemeral-session-key";
  return crypto.createHash("sha256").update(raw).digest();
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(plain: string, stored: string): { ok: boolean; needsUpgrade: boolean } {
  if (!stored) return { ok: false, needsUpgrade: false };
  if (stored.startsWith("scrypt:")) {
    const [, salt, hex] = stored.split(":");
    if (!salt || !hex) return { ok: false, needsUpgrade: false };
    const expected = Buffer.from(hex, "hex");
    const actual = crypto.scryptSync(plain, salt, 64);
    if (expected.length !== actual.length) return { ok: false, needsUpgrade: false };
    return { ok: crypto.timingSafeEqual(expected, actual), needsUpgrade: false };
  }
  return { ok: plain === stored, needsUpgrade: true };
}

export function signSessionToken(employeeId: string, passwordHash = ""): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  // pv ties the session to the current password: changing the password signs out every other device.
  const payload = Buffer.from(JSON.stringify({ sub: employeeId, exp, pv: pwTag(passwordHash) })).toString("base64url");
  const sig = crypto.createHmac("sha256", secretKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySessionToken(token?: string): string | null {
  return readSessionToken(token)?.sub ?? null;
}

function readSessionToken(token?: string): { sub: string; pv?: string } | null {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = crypto.createHmac("sha256", secretKey()).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { sub?: string; exp?: number; pv?: string };
    if (!data.sub || !data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    return { sub: data.sub, pv: data.pv };
  } catch {
    return null;
  }
}

export async function getSessionEmployeeId(): Promise<string | null> {
  const jar = await cookies();
  return verifySessionToken(jar.get(SESSION_COOKIE)?.value);
}

/**
 * The signed-in person's account, checked against the database on every request:
 * suspended accounts and sessions from before a password change are refused.
 */
export async function getSessionAccount(): Promise<{ access: AccessState; account: Account } | null> {
  const jar = await cookies();
  const t = readSessionToken(jar.get(SESSION_COOKIE)?.value);
  if (!t) return null;
  const access = await ensureAccessState();
  const account = access.accounts[t.sub];
  if (!account || account.suspended) return null;
  if (t.pv !== pwTag(account.password)) return null;
  return { access, account };
}

/* Lock an account for 15 minutes after 5 wrong passwords in a row. */
const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;
type AuthState = { fails: Record<string, { n: number; until?: number }> };

export async function lockedUntil(employeeId: string): Promise<number | null> {
  const s = await readStore<AuthState>("system_auth");
  const until = s?.fails?.[employeeId]?.until;
  return until && until > Date.now() ? until : null;
}

export async function recordLoginResult(employeeId: string, ok: boolean): Promise<{ locked: boolean }> {
  const s = (await readStore<AuthState>("system_auth")) ?? { fails: {} };
  const fails = { ...(s.fails ?? {}) };
  if (ok) {
    if (!fails[employeeId]) return { locked: false };
    delete fails[employeeId];
    await writeStore("system_auth", { fails }, "system");
    return { locked: false };
  }
  const cur = fails[employeeId] && !(fails[employeeId].until && fails[employeeId].until! < Date.now()) ? fails[employeeId] : { n: 0 };
  const n = cur.n + 1;
  const locked = n >= LOCK_AFTER;
  fails[employeeId] = locked ? { n: 0, until: Date.now() + LOCK_MINUTES * 60_000 } : { n };
  await writeStore("system_auth", { fails }, "system");
  return { locked };
}

export function sanitizeAccessState(state: AccessState): AccessState {
  const accounts = Object.fromEntries(
    Object.entries(state.accounts).map(([id, acc]) => [id, { ...acc, password: MASK }]),
  );
  return { ...state, accounts };
}

/** Two people must never share a User ID: the later one gets the next free PES number. */
export function dedupeUserIds(state: AccessState): { state: AccessState; changed: boolean } {
  const seen = new Set<string>();
  let max = Math.max(0, ...Object.values(state.accounts).map((a) => Number(String(a.userId).replace(/\D/g, "")) || 0));
  let changed = false;
  const accounts: Record<string, Account> = {};
  for (const [id, acc] of Object.entries(state.accounts)) {
    const key = String(acc.userId).trim().toLowerCase();
    if (!key || seen.has(key)) {
      max += 1;
      accounts[id] = { ...acc, userId: `PES-${String(max).padStart(3, "0")}` };
      changed = true;
    } else {
      seen.add(key);
      accounts[id] = acc;
    }
  }
  return { state: changed ? { ...state, accounts } : state, changed };
}

export async function ensureAccessState(): Promise<AccessState> {
  const existing = await readStoreCached<AccessState>("access");
  if (existing) {
    const migrated = migrateAccess(existing);
    const d = dedupeUserIds(migrated);
    if (d.changed) await writeStore("access", d.state, "system");
    return d.state;
  }
  if (process.env.SAMPLE_START !== "true") return bootstrapAccess();
  const hashed = hashPassword(DEMO_PASSWORD);
  const accounts = Object.fromEntries(
    Object.entries(defaultAccounts()).map(([id, acc]) => [id, { ...acc, password: hashed }]),
  );
  const fresh: AccessState = {
    profiles: defaultProfiles(),
    accounts,
    log: [],
    version: ACCESS_VERSION,
  };
  await writeStore("access", fresh, "system");
  return fresh;
}

/**
 * A brand-new live portal: no sample people and no default passwords. Only one Super Admin exists,
 * signing in with the official email (SUPER_ADMIN_EMAIL). Nobody knows the starting password –
 * the Super Admin sets one with "reset by email", which only the inbox owner can open.
 */
async function bootstrapAccess(): Promise<AccessState> {
  const email = (process.env.SUPER_ADMIN_EMAIL ?? "").trim().toLowerCase() || undefined;
  const acc: Account = {
    employeeId: "E01", userId: "PES-001", email, password: hashPassword(crypto.randomBytes(24).toString("hex")),
    profileId: "superadmin", overrides: {}, suspended: false,
  };
  const fresh: AccessState = { profiles: defaultProfiles(), accounts: { E01: acc }, log: [], version: ACCESS_VERSION };
  await writeStore("access", fresh, "system");
  // The Super Admin's own employee card, to be filled in by them.
  if (!(await readStore("hr"))) {
    const today = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
    await writeStore("hr", {
      seededThrough: today,
      employees: [{
        id: "E01", name: "Super Admin", department: "Operations", designation: "Super Admin", fatherName: "", cnic: "", dob: "", phone: "", whatsapp: "",
        email: email ?? "", lastEducation: "", presentAddress: "", permanentAddress: "", city: "", emergencyContact: "", joiningDate: today, documents: [],
        filingStatus: "Active", employmentType: "Full time", bankName: "", accountNo: "", bankCity: "", iban: "", basicSalary: 0, salaryLocked: false,
      }],
      punches: [], leaves: [], corrections: [], profileChanges: [], holidays: [],
    }, "system");
  }
  return fresh;
}

export function mergeAndHashPasswords(incoming: AccessState, existing: AccessState): AccessState {
  const accounts: Record<string, Account> = {};
  for (const [id, acc] of Object.entries(incoming.accounts)) {
    const prev = existing.accounts[id];
    const isMaskedOrEmpty = !acc.password || acc.password === MASK;
    const nextPassword = isMaskedOrEmpty
      ? (prev?.password ?? hashPassword(DEMO_PASSWORD))
      : acc.password.startsWith("scrypt:")
        ? acc.password
        : hashPassword(acc.password);
    accounts[id] = { ...acc, password: nextPassword };
  }
  return dedupeUserIds({ ...incoming, accounts }).state;
}

/** Find an account by User ID or sign-in email. SUPER_ADMIN_EMAIL (Vercel) always opens the first Super Admin. */
export function findAccount(state: AccessState, login: string): Account | undefined {
  const who = login.trim().toLowerCase();
  if (!who) return undefined;
  const all = Object.values(state.accounts);
  const sa = (process.env.SUPER_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const firstSuper = all.find((a) => a.profileId === "superadmin" && !a.suspended);
  const byEmail = all.find((a) => !!a.email && a.email.toLowerCase() === who);
  if (byEmail) return byEmail;
  // A Super Admin signs in with their email only, never with a User ID (when an email is set,
  // so nobody can be locked out by a missing email).
  const byId = all.find((a) => a.userId.toLowerCase() === who);
  if (byId) {
    if (byId.profileId === "superadmin" && (byId.email || (sa && firstSuper?.employeeId === byId.employeeId))) return undefined;
    return byId;
  }
  if (sa && who === sa) return all.find((a) => a.profileId === "superadmin" && !a.suspended);
  return undefined;
}

/** Email address the reset link goes to for this account (Super Admin only). */
export function resetEmailFor(acc: Account): string | null {
  if (acc.profileId !== "superadmin" || acc.suspended) return null;
  return (acc.email || process.env.SUPER_ADMIN_EMAIL || "").trim().toLowerCase() || null;
}

const RESET_MINUTES = 30;

/** One-time reset link token: expires in 30 minutes and stops working once the password changes. */
export function signResetToken(acc: Account): string {
  const payload = Buffer.from(JSON.stringify({ sub: acc.employeeId, exp: Math.floor(Date.now() / 1000) + RESET_MINUTES * 60, pw: pwTag(acc.password), t: "reset" })).toString("base64url");
  const sig = crypto.createHmac("sha256", secretKey()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyResetToken(token: string, state: AccessState): Account | null {
  const [payload, sig] = (token || "").split(".");
  if (!payload || !sig) return null;
  const expected = crypto.createHmac("sha256", secretKey()).update(payload).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { sub?: string; exp?: number; pw?: string; t?: string };
    if (d.t !== "reset" || !d.sub || !d.exp || d.exp < Math.floor(Date.now() / 1000)) return null;
    const acc = state.accounts[d.sub];
    if (!acc || acc.profileId !== "superadmin" || acc.suspended || pwTag(acc.password) !== d.pw) return null;
    return acc;
  } catch {
    return null;
  }
}

export function isSuperAdminAccount(state: AccessState, employeeId: string): boolean {
  const acc = state.accounts[employeeId];
  return Boolean(acc && !acc.suspended && acc.profileId === "superadmin");
}
