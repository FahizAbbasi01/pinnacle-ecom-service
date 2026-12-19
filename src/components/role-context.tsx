"use client";

/**
 * SESSION + ACCESS
 * ----------------
 * Uses server-verified HTTP-only session cookies + Supabase Postgres when configured,
 * falling back to browser localStorage in sample mode.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Role } from "@/lib/roles";
import {
  defaultAccounts, defaultProfiles, effectivePerm, migrateAccess, ACCESS_VERSION, type Account, type AccessLog, type Level, type ModulePerm, type Profile,
} from "@/lib/access";
import { dt } from "@/lib/dates";
import { persistStoreState, resetStoreState } from "@/lib/remote-store";

const KEY = "pinnacle.access.v1";
const SESSION = "pinnacle.session.v1";

type AccessState = { profiles: Profile[]; accounts: Record<string, Account>; log: AccessLog[]; version?: number };

type Ctx = {
  ready: boolean;
  remoteMode: boolean;
  /** Live portal starts with no sample data (only the Super Admin). */
  emptyStart: boolean;
  now: Date | null;
  /** Signed-in employee (null = signed out). */
  sessionId: string | null;
  /** Employee whose view is shown: the signed-in person, or someone the Super Admin is previewing. */
  me: string;
  viewingAs: string | null;
  role: Role;
  profile?: Profile;
  account?: Account;
  perm: (slug: string) => ModulePerm;
  can: (slug: string, level?: Level) => boolean;
  seesSalary: boolean;
  canApprove: boolean;
  /** True for the real signed-in Super Admin (even while previewing someone else). */
  isOwner: boolean;
  login: (userId: string, password: string) => Promise<string | null>;
  logout: () => void;
  viewAs: (employeeId: string | null) => void;
  // account management
  profiles: Profile[];
  accounts: Record<string, Account>;
  log: AccessLog[];
  panelOf: (employeeId: string) => Role;
  saveProfile: (p: Profile) => void;
  deleteProfile: (id: string) => string | null;
  updateAccount: (employeeId: string, patch: Partial<Account>, note: string) => string | null;
  ensureAccount: (employeeId: string) => void;
  removeAccount: (employeeId: string) => void;
  resetAccess: () => void;
};

const RoleContext = createContext<Ctx | null>(null);

function fresh(): AccessState {
  return { profiles: defaultProfiles(), accounts: defaultAccounts(), log: [], version: ACCESS_VERSION };
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [now, setNow] = useState<Date | null>(null);
  const [ready, setReady] = useState(false);
  const [remoteMode, setRemoteMode] = useState(false);
  const [emptyStart, setEmptyStart] = useState(false);
  const [state, setState] = useState<AccessState | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [viewingAs, setViewingAs] = useState<string | null>(null);
  const dirtyRef = useRef(false);

  useEffect(() => {
    let active = true;
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);

    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { remote?: boolean; emptyStart?: boolean; sessionId?: string | null; access?: AccessState | null };
          if (data.remote) {
            if (!active) return;
            setRemoteMode(true);
            setEmptyStart(data.emptyStart !== false);
            setSessionId(data.sessionId ?? null);
            setState(data.access ? migrateAccess(data.access) : { profiles: [], accounts: {}, log: [], version: ACCESS_VERSION });
            setReady(true);
            return;
          }
        }
      } catch {}

      if (!active) return;
      let s: AccessState | null = null;
      try { const raw = localStorage.getItem(KEY); if (raw) s = JSON.parse(raw); } catch {}
      setRemoteMode(false);
      setState(s ? migrateAccess(s) : fresh());
      try { setSessionId(localStorage.getItem(SESSION)); } catch {}
      setReady(true);
    })();

    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    if (!ready || !state) return;
    if (remoteMode) {
      if (!dirtyRef.current || !sessionId || state.accounts[sessionId]?.profileId !== "superadmin") return;
      dirtyRef.current = false;
    }
    persistStoreState("access", KEY, state, remoteMode);
  }, [ready, state, remoteMode, sessionId]);

  const update = useCallback((fn: (s: AccessState) => AccessState) => {
    dirtyRef.current = true;
    setState((s) => (s ? fn(s) : s));
  }, []);

  const value = useMemo<Ctx>(() => {
    const s = state ?? { profiles: [], accounts: {}, log: [] };
    const realAccount = sessionId ? s.accounts[sessionId] : undefined;
    // A suspended or removed account is signed out straight away.
    const signedIn = realAccount && !realAccount.suspended ? sessionId : null;
    const profileOf = (id?: string) => s.profiles.find((p) => p.id === (id ? s.accounts[id]?.profileId : undefined));
    const isOwner = !!signedIn && profileOf(signedIn)?.id === "superadmin";
    const me = (isOwner && viewingAs) || signedIn || "";
    const account = s.accounts[me];
    const profile = profileOf(me);
    const perm = (slug: string) => effectivePerm(profile, account, slug);
    const superCount = () => Object.values(s.accounts).filter((a) => a.profileId === "superadmin" && !a.suspended).length;
    const logLine = (text: string): AccessLog => ({ at: dt(new Date()), byId: signedIn ?? "", text });

    return {
      ready: ready && !!state && !!now,
      remoteMode,
      emptyStart,
      now,
      sessionId: signedIn,
      me,
      viewingAs: isOwner && viewingAs ? viewingAs : null,
      role: profile?.panel ?? "employee",
      profile,
      account,
      perm,
      can: (slug, level = 1) => perm(slug).level >= level,
      seesSalary: profile?.id === "superadmin" || (account?.salary ?? profile?.salary ?? false),
      canApprove: profile?.id === "superadmin" || (account?.approve ?? profile?.approve ?? false),
      isOwner,
      login: async (userId, password) => {
        if (remoteMode) {
          try {
            const res = await fetch("/api/auth/login", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId, password }),
            });
            const json = (await res.json()) as { error?: string; sessionId?: string; access?: AccessState };
            if (!res.ok) return json.error ?? "Wrong User ID or password.";
            dirtyRef.current = false;
            if (json.access) setState(migrateAccess(json.access));
            setSessionId(json.sessionId ?? null);
            setViewingAs(null);
            return null;
          } catch {
            return "Unable to reach server. Please try again.";
          }
        }
        const who = userId.trim().toLowerCase();
        const a = Object.values(s.accounts).find((x) => x.userId.toLowerCase() === who || (!!x.email && x.email.toLowerCase() === who));
        if (!a || a.password !== password) return "Wrong User ID or password.";
        if (a.suspended) return "Your account is suspended. Please contact the office.";
        setSessionId(a.employeeId);
        setViewingAs(null);
        try { localStorage.setItem(SESSION, a.employeeId); } catch {}
        return null;
      },
      logout: () => {
        setSessionId(null);
        setViewingAs(null);
        if (remoteMode) {
          dirtyRef.current = false;
          fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
          setState({ profiles: [], accounts: {}, log: [], version: ACCESS_VERSION });
        } else {
          try { localStorage.removeItem(SESSION); } catch {}
        }
      },
      viewAs: (id) => setViewingAs(id && id !== signedIn ? id : null),
      profiles: s.profiles,
      accounts: s.accounts,
      log: s.log,
      panelOf: (id) => profileOf(id)?.panel ?? "employee",
      saveProfile: (p) => update((st) => {
        if (p.id === "superadmin") return st;
        const exists = st.profiles.some((x) => x.id === p.id);
        return {
          ...st,
          profiles: exists ? st.profiles.map((x) => (x.id === p.id ? p : x)) : [...st.profiles, p],
          log: [logLine(`${exists ? "Changed" : "Created"} profile “${p.name}”`), ...st.log],
        };
      }),
      deleteProfile: (id) => {
        if (id === "superadmin") return "The Super Admin profile can't be deleted.";
        const used = Object.values(s.accounts).filter((a) => a.profileId === id).length;
        if (used) return `${used} employee${used > 1 ? "s use" : " uses"} this profile. Move them to another profile first.`;
        const name = s.profiles.find((p) => p.id === id)?.name;
        update((st) => ({ ...st, profiles: st.profiles.filter((p) => p.id !== id), log: [logLine(`Deleted profile “${name}”`), ...st.log] }));
        return null;
      },
      updateAccount: (employeeId, patch, note) => {
        const cur = s.accounts[employeeId];
        if (!cur) return "No account for this employee.";
        const losingSuper = cur.profileId === "superadmin" && !cur.suspended &&
          ((patch.profileId && patch.profileId !== "superadmin") || patch.suspended);
        if (patch.profileId === "superadmin" && cur.profileId !== "superadmin" && superCount() >= 1) return "Only one Super Admin is allowed. Use Admin for everyone else.";
                if (losingSuper && employeeId === sessionId) return "You are signed in as this person. A Super Admin can't remove their own Super Admin access – ask another Super Admin to do it.";
                if (losingSuper && superCount() <= 1) return "At least one active Super Admin is needed, so this can't be changed.";
        if (patch.email) {
          const e = patch.email.trim().toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return "Enter a valid email address.";
          const clash = Object.values(s.accounts).some((a) => a.employeeId !== employeeId && (a.email ?? "").toLowerCase() === e);
          if (clash) return "This email is already used by someone else.";
          patch = { ...patch, email: e };
        }
        if (patch.userId) {
          const clash = Object.values(s.accounts).some((a) => a.employeeId !== employeeId && a.userId.toLowerCase() === patch.userId!.toLowerCase());
          if (clash) return "This User ID is already used by someone else.";
        }
        update((st) => ({
          ...st,
          accounts: { ...st.accounts, [employeeId]: { ...st.accounts[employeeId], ...patch } },
          log: [logLine(note), ...st.log],
        }));
        if (patch.suspended && employeeId === viewingAs) setViewingAs(null);
        return null;
      },
      ensureAccount: (employeeId) => update((st) => {
        if (st.accounts[employeeId]) return st;
        const n = Math.max(0, ...Object.values(st.accounts).map((a) => Number(a.userId.replace(/\D/g, "")) || 0)) + 1;
        return {
          ...st,
          accounts: { ...st.accounts, [employeeId]: { employeeId, userId: `PES-${String(n).padStart(3, "0")}`, password: "pinnacle@123", profileId: "staff", overrides: {}, suspended: false } },
          log: [logLine(`Created login for ${employeeId} (General Staff)`), ...st.log],
        };
      }),
      removeAccount: (employeeId) => update((st) => {
        const { [employeeId]: _, ...rest } = st.accounts;
        return { ...st, accounts: rest };
      }),
      resetAccess: () => {
        resetStoreState("access", KEY, remoteMode).catch(() => {});
        setState(fresh());
      },
    };
  }, [ready, remoteMode, emptyStart, state, now, sessionId, viewingAs, update]);

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used inside RoleProvider");
  return ctx;
}
