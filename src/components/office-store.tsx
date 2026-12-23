"use client";

/**
 * OFFICE STORE (sample mode)
 * Office Policy, Service Charges, the change history for both, and notifications.
 * Saved in this browser until the database is connected.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ChangeLog, Notification, Policy, Service } from "@/lib/office-types";
import { applyPolicy } from "@/lib/policy";
import { dt, ymd } from "@/lib/dates";
import { useRole } from "./role-context";
import { loadStoreState, persistStoreState, resetStoreState, subscribeStoreState } from "@/lib/remote-store";

const KEY = "pinnacle.office.v1";

type State = { policy: Policy; services: Service[]; log: ChangeLog[]; notifications: Notification[]; seq: number };

export function defaultPolicy(today: string): Policy {
  return {
    effectiveFrom: today,
    shiftStart: "09:00",
    shiftEnd: "17:30",
    graceMinutes: 15,
    workingDays: [1, 2, 3, 4, 5, 6],
    late: {
      basis: "day",
      // Example values – the office sets its own.
      slabs: [
        { from: 16, to: 30, percent: 10 },
        { from: 31, to: 60, percent: 25 },
        { from: 61, to: 120, percent: 40 },
      ],
      halfDayAfter: 120,
    },
    early: {
      basis: "day",
      slabs: [
        { from: 16, to: 30, percent: 10 },
        { from: 31, to: 60, percent: 25 },
        { from: 61, to: 120, percent: 40 },
      ],
      halfDayAfter: 120,
    },
    absentDays: 1,
    leave: { Casual: 10, Sick: 8, Annual: 14, shortPerMonth: 2 },
    payrollDay: 10,
    startDate: "",
    retentionPercent: 15,
    retentionOfGross: true,
    approvals: { leave: "sup_admin_sa", shortLeave: "sup_admin_sa", correction: "sup_admin" },
    fixedFine: { E05: 300 },
    misc: {
      E07: [{ id: "m1", label: "Income tax", amount: 1250 }],
      E11: [{ id: "m2", label: "Advance salary instalment", amount: 10000 }, { id: "m3", label: "Income tax", amount: 1250 }],
      E03: [{ id: "m4", label: "Income tax", amount: 6200 }, { id: "m5", label: "Car loan instalment", amount: 15000 }],
      E06: [{ id: "m6", label: "Income tax", amount: 2900 }],
    },
  };
}

function defaultServices(at: string): Service[] {
  const s = (id: string, name: string, category: string, price: number, unit: string, notes = ""): Service =>
    ({ id, name, category, price, unit, notes, updatedAt: at, updatedBy: "E01" });
  return [
    s("S1", "Daraz store setup", "Marketplace setup", 35000, "one-time", "Store creation, branding, first 20 listings"),
    s("S2", "Amazon seller onboarding", "Marketplace setup", 85000, "one-time", "Account approval support and first 30 listings"),
    s("S3", "Shopify website", "Website", 120000, "one-time", "Theme setup, 50 products, payment and courier integration"),
    s("S4", "Brand store design", "Website", 45000, "one-time"),
    s("S5", "Product listing", "Catalogue", 250, "per listing", "Title, description, 5 photos"),
    s("S6", "Product photography", "Catalogue", 600, "per product"),
    s("S7", "Account management – Silver", "Monthly retainer", 25000, "per month", "1 marketplace, 50 SKUs"),
    s("S8", "Account management – Gold", "Monthly retainer", 45000, "per month", "2 marketplaces, 200 SKUs, ads"),
    s("S9", "Social media ads management", "Marketing", 20000, "per month", "Ad spend not included"),
  ];
}

function fresh(now: Date): State {
  return { policy: defaultPolicy(ymd(now)), services: defaultServices(dt(now)), log: [], notifications: [], seq: 1 };
}

type Ctx = State & {
  savePolicy: (p: Policy, changes: string[]) => void;
  saveService: (s: Omit<Service, "updatedAt" | "updatedBy">) => void;
  deleteService: (id: string) => void;
  /** Send a notification to an employee id, "role:admin" / "role:superadmin", or "all". */
  notify: (n: Omit<Notification, "id" | "at" | "readBy">) => void;
  markRead: (ids: string[], who: string) => void;
  reset: () => void;
};

const OfficeContext = createContext<Ctx | null>(null);

export function OfficeProvider({ children }: { children: React.ReactNode }) {
  const { now, sessionId, ready, remoteMode, emptyStart } = useRole();
  const [state, setState] = useState<State | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!ready || !now) return;
    if (remoteMode && !sessionId) {
      setState(null);
      setHydrated(false);
      return;
    }
    if (hydrated) return;
    let active = true;
    (async () => {
      let s = await loadStoreState<State>("office", KEY, remoteMode);
      if (!active) return;
      // Payroll update: retention is now 15% of gross salary by default.
      if (s && s.policy.startDate === undefined) s = { ...s, policy: { ...s.policy, startDate: "" } };
      // Early check-out rule added later: start it from the existing late-coming rule so it works right away.
      if (s && !s.policy.early) s = { ...s, policy: { ...s.policy, early: { basis: s.policy.late.basis, slabs: s.policy.late.slabs.map((x) => ({ ...x })), halfDayAfter: s.policy.late.halfDayAfter } } };
      if (s && !s.policy.retentionOfGross) s = { ...s, policy: { ...s.policy, retentionPercent: 15, retentionOfGross: true } };
      const st = s ?? (remoteMode && emptyStart ? (() => { const f = fresh(now); return { ...f, services: [], policy: { ...f.policy, startDate: "2026-12-01" } }; })() : fresh(now));
      applyPolicy(st.policy);
      setState(st);
      setHydrated(true);
    })();
    return () => { active = false; };
  }, [ready, now, remoteMode, sessionId, hydrated]);

  useEffect(() => {
    if (!hydrated || !state || !ready) return;
    applyPolicy(state.policy);
    if (remoteMode && !sessionId) return;
    persistStoreState("office", KEY, state, remoteMode, (server, sent) => setState((cur) => (cur === sent ? server : cur)));
  }, [hydrated, state, ready, remoteMode, sessionId]);

  // Pick up changes made by other people without a manual refresh.
  useEffect(() => {
    if (!hydrated || !remoteMode || !sessionId) return;
    return subscribeStoreState<State>("office", remoteMode, (data) => setState(data));
  }, [hydrated, remoteMode, sessionId]);

  const update = useCallback((fn: (s: State) => State) => setState((s) => (s ? fn(s) : s)), []);

  const value = useMemo<Ctx | null>(() => {
    if (!state) return null;
    const by = sessionId ?? "";
    return {
      ...state,
      savePolicy: (p, changes) => update((st) => ({
        ...st,
        policy: p,
        log: [...changes.map((text) => ({ at: dt(new Date()), byId: by, area: "Office Policy" as const, text })), ...st.log],
      })),
      saveService: (svc) => update((st) => {
        const old = st.services.find((x) => x.id === svc.id);
        const text = !old ? `Added “${svc.name}” at Rs ${svc.price.toLocaleString("en-PK")} ${svc.unit}`
          : old.price !== svc.price ? `“${svc.name}”: Rs ${old.price.toLocaleString("en-PK")} → Rs ${svc.price.toLocaleString("en-PK")}`
          : `Updated “${svc.name}”`;
        const row = { ...svc, updatedAt: dt(new Date()), updatedBy: by };
        return {
          ...st,
          services: old ? st.services.map((x) => (x.id === svc.id ? row : x)) : [...st.services, row],
          log: [{ at: dt(new Date()), byId: by, area: "Service Charges", text }, ...st.log],
        };
      }),
      deleteService: (id) => update((st) => {
        const old = st.services.find((x) => x.id === id);
        return {
          ...st,
          services: st.services.filter((x) => x.id !== id),
          log: old ? [{ at: dt(new Date()), byId: by, area: "Service Charges", text: `Removed “${old.name}”` }, ...st.log] : st.log,
        };
      }),
      notify: (n) => update((st) => ({
        ...st,
        seq: st.seq + 1,
        // Unique id (counter + time + random) so two people creating a notification at the same moment never clash.
        notifications: [{ ...n, id: `N${st.seq}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: dt(new Date()), readBy: [] }, ...st.notifications].slice(0, 300),
      })),
      markRead: (ids, who) => update((st) => ({
        ...st,
        notifications: st.notifications.map((x) => (ids.includes(x.id) && !x.readBy.includes(who) ? { ...x, readBy: [...x.readBy, who] } : x)),
      })),
      reset: () => {
        resetStoreState("office", KEY, remoteMode).catch(() => {});
        setState(fresh(new Date()));
      },
    };
  }, [state, sessionId, remoteMode, update]);

  return <OfficeContext.Provider value={value}>{children}</OfficeContext.Provider>;
}

export function useOffice() {
  return useContext(OfficeContext);
}
