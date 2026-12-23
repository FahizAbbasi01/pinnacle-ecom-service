"use client";

/**
 * REQUESTS STORE (sample mode)
 * Internal requests & approvals with their discussion. Saved in this browser
 * until the database is connected.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Attachment, InternalRequest, RequestMessage, RequestStatus } from "@/lib/request-types";
import { REQUEST_STATUS } from "@/lib/request-types";
import { dt } from "@/lib/dates";
import { useRole } from "./role-context";
import { useOffice } from "./office-store";
import { loadStoreState, persistStoreState, resetStoreState, subscribeStoreState } from "@/lib/remote-store";

const KEY = "pinnacle.requests.v2";

type State = { requests: InternalRequest[]; seq: number };

const hoursAgo = (now: Date, h: number) => dt(new Date(now.getTime() - h * 3600_000));

function seed(now: Date): State {
  const msg = (id: string, h: number, byId: string, text: string, extra: Partial<RequestMessage> = {}): RequestMessage =>
    ({ id, at: hoursAgo(now, h), byId, kind: "message", text, ...extra });
  const r: InternalRequest[] = [
    {
      id: "RQ-104", subject: "Advance salary Rs 25,000", category: "HR, Leave & Attendance", details: "Need an advance for my sister's wedding. Can be cut in 5 monthly parts.",
      createdById: "E11", createdAt: hoursAgo(now, 30), sentToId: "E03", holderId: "E01", status: "discussion", updatedAt: hoursAgo(now, 3), attachments: [],
      people: ["E11", "E03", "E02", "E01"],
      messages: [
        msg("m1", 28, "E03", "Owais is a regular performer. Recommended. Forwarding to Admin.", { kind: "forward", toId: "E02" }),
        msg("m2", 20, "E02", "No previous advance pending. Forwarding to Sir for final OK.", { kind: "forward", toId: "E01" }),
        msg("m3", 3, "E01", "OK in principle. Make it 4 parts instead of 5.", { kind: "status", status: "discussion" }),
      ],
    },
    {
      id: "RQ-105", subject: "New headset for support desk", category: "Budget & Expense Approval", details: "My headset mic is broken; customers can't hear me on calls.",
      createdById: "E12", createdAt: hoursAgo(now, 6), sentToId: "E04", holderId: "E04", status: "open", updatedAt: hoursAgo(now, 6), attachments: [],
      people: ["E12", "E04"], messages: [],
    },
    {
      id: "RQ-106", subject: "Approval to give Metro Bakers one free month", category: "Special Offers & Promotions", details: "Client is unhappy about the listing delay. Suggest one month of management free to keep them.",
      createdById: "E07", createdAt: hoursAgo(now, 4), sentToId: "E03", holderId: "E03", status: "working", updatedAt: hoursAgo(now, 2), attachments: [],
      people: ["E07", "E03"],
      messages: [msg("m4", 2, "E03", "Checking their payment history first.", { kind: "status", status: "working" })],
    },
    {
      id: "RQ-101", subject: "Printer toner for accounts", category: "Inventory, Stock & Fulfillment", details: "Toner finished. Need 2 cartridges (HP 26A).",
      createdById: "E06", createdAt: hoursAgo(now, 75), sentToId: "E02", holderId: "E02", status: "resolved", updatedAt: hoursAgo(now, 50), attachments: [],
      people: ["E06", "E02"],
      messages: [msg("m5", 50, "E02", "Bought and handed over to Fatima.", { kind: "status", status: "resolved" })],
    },
  ];
  return { requests: r, seq: 107 };
}

type NewRequest = { subject: string; category: string; details: string; holderId: string; attachments: Attachment[] };

type Ctx = {
  requests: InternalRequest[];
  get: (id: string) => InternalRequest | undefined;
  create: (r: NewRequest, byId: string) => string;
  reply: (id: string, byId: string, text: string, attachments?: Attachment[]) => void;
  forward: (id: string, byId: string, toId: string, text: string) => void;
  setStatus: (id: string, byId: string, status: RequestStatus, text: string) => void;
  reset: () => void;
};

const RequestsContext = createContext<Ctx | null>(null);

export function RequestsProvider({ children }: { children: React.ReactNode }) {
  const { now, ready, remoteMode, emptyStart, sessionId } = useRole();
  const office = useOffice();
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
      const loaded = await loadStoreState<State>("requests", KEY, remoteMode);
      if (!active) return;
      setState(loaded ?? (remoteMode && emptyStart ? { requests: [], seq: 1 } : seed(now)));
      setHydrated(true);
    })();
    return () => { active = false; };
  }, [ready, now, remoteMode, sessionId, hydrated]);

  useEffect(() => {
    if (!hydrated || !state || !ready) return;
    if (remoteMode && !sessionId) return;
    persistStoreState("requests", KEY, state, remoteMode, (server, sent) => setState((cur) => (cur === sent ? server : cur)));
  }, [hydrated, state, ready, remoteMode, sessionId]);

  // Pick up changes made by other people without a manual refresh.
  useEffect(() => {
    if (!hydrated || !remoteMode || !sessionId) return;
    return subscribeStoreState<State>("requests", remoteMode, (data) => setState(data));
  }, [hydrated, remoteMode, sessionId]);

  const update = useCallback((fn: (s: State) => State) => setState((prev) => (prev ? fn(prev) : prev)), []);

  const value = useMemo<Ctx | null>(() => {
    if (!state) return null;
    const s = state;
    const find = (id: string) => s.requests.find((r) => r.id === id);
    const lbl = (id: string) => id.split("_")[0];
    const tell = (to: string[], text: string, id: string) => {
      for (const p of new Set(to)) office?.notify({ to: p, text, href: `/requests/${id}`, kind: "request" });
    };
    const patch = (id: string, fn: (r: InternalRequest) => InternalRequest) =>
      update((st) => ({ ...st, requests: st.requests.map((r) => (r.id === id ? fn(r) : r)) }));
    const mid = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

    return {
      requests: s.requests,
      get: find,
      create: (n, byId) => {
        // Unique id: two people sending a request at the same moment must never get the same number.
        const id = `RQ-${s.seq}_${Math.random().toString(36).slice(2, 5)}`;
        const at = dt(new Date());
        const r: InternalRequest = {
          id, subject: n.subject, category: n.category, details: n.details, createdById: byId, createdAt: at, sentToId: n.holderId, holderId: n.holderId,
          status: "open", updatedAt: at, attachments: n.attachments, messages: [], people: [...new Set([byId, n.holderId])],
        };
        update((st) => ({ requests: [r, ...st.requests], seq: st.seq + 1 }));
        if (n.holderId !== byId) tell([n.holderId], `New request (${lbl(id)}): ${n.subject}`, id);
        return id;
      },
      reply: (id, byId, text, attachments) => {
        const r = find(id);
        if (!r) return;
        patch(id, (x) => ({
          ...x, updatedAt: dt(new Date()), people: [...new Set([...x.people, byId])],
          status: x.status === "open" && byId === x.holderId ? "discussion" : x.status,
          messages: [...x.messages, { id: mid(), at: dt(new Date()), byId, kind: "message", text, attachments: attachments?.length ? attachments : undefined }],
        }));
        tell([r.createdById, r.holderId].filter((p) => p !== byId), `New message on ${lbl(id)}: ${r.subject}`, id);
      },
      forward: (id, byId, toId, text) => {
        const r = find(id);
        if (!r || toId === r.holderId) return;
        patch(id, (x) => ({
          ...x, holderId: toId, updatedAt: dt(new Date()), people: [...new Set([...x.people, byId, toId])],
          status: x.status === "open" ? "open" : x.status,
          messages: [...x.messages, { id: mid(), at: dt(new Date()), byId, kind: "forward", toId, text }],
        }));
        tell([toId], `Request forwarded to you (${lbl(id)}): ${r.subject}`, id);
        if (r.createdById !== byId && r.createdById !== toId) tell([r.createdById], `Your request ${lbl(id)} was forwarded.`, id);
      },
      setStatus: (id, byId, status, text) => {
        const r = find(id);
        if (!r || r.status === status) return;
        patch(id, (x) => ({
          ...x, status, updatedAt: dt(new Date()), people: [...new Set([...x.people, byId])],
          messages: [...x.messages, { id: mid(), at: dt(new Date()), byId, kind: "status", status, text }],
        }));
        if (r.createdById !== byId) tell([r.createdById], `Your request ${lbl(id)} is now: ${REQUEST_STATUS[status].label}`, id);
      },
      reset: () => {
        resetStoreState("requests", KEY, remoteMode).catch(() => {});
        setState(seed(new Date()));
      },
    };
  }, [state, remoteMode, update, office]);

  return <RequestsContext.Provider value={value}>{children}</RequestsContext.Provider>;
}

export function useRequests() {
  return useContext(RequestsContext);
}
