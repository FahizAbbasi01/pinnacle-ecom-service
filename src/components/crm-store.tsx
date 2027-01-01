"use client";

/**
 * CRM STORE (sample mode)
 * -----------------------
 * Clients, leads and follow-ups, complaints/queries, visitors, and call & chat records.
 * Saved in this browser (localStorage) until the database is connected; each action below
 * becomes an insert/update call then. Pages only use `useCRM()`.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type {
  Client, Lead, FollowUpLog, Ticket, TicketNote, Visitor, CallLog, ChatLog, AutoAssign, LeadStatus, TicketStatus,
} from "@/lib/crm-types";
import { seedCalls, seedChats, seedClients, seedLeads, seedTickets, seedVisitors, EXTENSIONS } from "@/lib/crm-seed";
import { SLA, slaDue, type Priority, type SlaRule } from "@/lib/policy";
import { dt, parseDt, ymd } from "@/lib/dates";
import { useRole } from "./role-context";
import { useOffice } from "./office-store";
import { phoneKey, samePhone } from "@/lib/phone";
import { isFresh, moveToTrash, restoreFromTrash, type TrashItem } from "@/lib/trash";
import { loadStoreState, persistStoreState, resetStoreState, subscribeStoreState } from "@/lib/remote-store";

const KEY = "pinnacle.crm.v4";

type State = {
  clients: Client[];
  leads: Lead[];
  followUps: FollowUpLog[];
  tickets: Ticket[];
  visitors: Visitor[];
  calls: CallLog[];
  chats: ChatLog[];
  extensions: Record<string, string>;
  sla: Record<Priority, SlaRule>;
  autoAssign: AutoAssign;
  seq: number;
  /** Deleted records (kept for a few days). Only the Super Admin receives this list. */
  trash?: TrashItem[];
};

function fresh(now: Date): State {
  const clients = seedClients(now);
  const { leads, followUps } = seedLeads(now, clients);
  return {
    clients, leads, followUps,
    tickets: seedTickets(now, clients),
    visitors: seedVisitors(now),
    calls: seedCalls(now, leads),
    chats: seedChats(now, leads),
    extensions: { ...EXTENSIONS },
    sla: { very_high: { hours: SLA.very_high.hours }, high: { workingDays: SLA.high.workingDays }, medium: { workingDays: SLA.medium.workingDays }, low: { workingDays: SLA.low.workingDays } },
    autoAssign: { enabled: false, agentIds: ["E03", "E05", "E07", "E11", "E15", "E21"], nextIndex: 0 },
    seq: 1,
  };
}

type NewLead = Omit<Lead, "id" | "createdAt" | "status" | "agentId"> & { agentId?: string };

type Ctx = State & {
  today: string;
  now: Date;
  nowDt: string;
  client: (id: string) => Client | undefined;
  lead: (id: string) => Lead | undefined;
  ticket: (id: string) => Ticket | undefined;
  followUpsOf: (leadId: string) => FollowUpLog[];
  ticketDue: (t: Ticket) => Date;
  isOverdue: (t: Ticket) => boolean;
  // clients
  saveClient: (c: Client) => void;
  /** Returns "" (and adds nothing) when a client already has this number. */
  addClient: (c: Omit<Client, "id" | "createdAt" | "archived">) => string;
  /** The lead / client that already owns this number (ignoring `exceptId`). */
  leadByPhone: (phone: string, exceptId?: string) => Lead | undefined;
  clientByPhone: (phone: string, exceptId?: string) => Client | undefined;
  importClients: (rows: Omit<Client, "id" | "createdAt" | "archived">[]) => number;
  archiveClient: (id: string, archived: boolean) => void;
  deleteClient: (id: string) => void;
  /** Super Admin only: move leads / tickets to Trash. */
  deleteLeads: (ids: string[], by: string) => void;
  deleteTicket: (id: string, by: string) => void;
  /** Leads whose number repeats an earlier lead's number (the lead that has moved on, or the oldest, is kept). */
  repeatedLeadIds: string[];
  trashItems: TrashItem[];
  restoreTrash: (trashId: string) => void;
  purgeTrash: (trashId: string | "all") => void;
  mergeClients: (fromId: string, intoId: string) => void;
  // leads
  addLead: (l: NewLead, byId: string) => string;
  updateLead: (id: string, patch: Partial<Lead>) => void;
  logFollowUp: (leadId: string, f: Omit<FollowUpLog, "id" | "leadId">, status: LeadStatus, nextAt?: string) => void;
  convertLead: (leadId: string) => string;
  setAutoAssign: (a: AutoAssign) => void;
  // tickets
  addTicket: (t: Omit<Ticket, "id" | "createdAt" | "status" | "notes">) => string;
  updateTicket: (id: string, patch: Partial<Ticket>) => void;
  addTicketNote: (id: string, note: Omit<TicketNote, "at">, status?: TicketStatus) => void;
  setSla: (p: Priority, r: SlaRule) => void;
  // visitors
  addVisitor: (v: Omit<Visitor, "id" | "timeIn"> & { timeIn?: string }) => void;
  checkOutVisitor: (id: string) => void;
  // calls & chats
  addCall: (c: Omit<CallLog, "id">) => void;
  addChat: (c: Omit<ChatLog, "id">) => void;
  setExtension: (employeeId: string, ext: string) => void;
  reset: () => void;
};

const CRMContext = createContext<Ctx | null>(null);

export function CRMProvider({ children }: { children: React.ReactNode }) {
  const { now, ready, remoteMode, emptyStart, sessionId, isOwner } = useRole();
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
      const loaded = await loadStoreState<State>("crm", KEY, remoteMode);
      if (!active) return;
      setState(loaded ?? (remoteMode && emptyStart ? { ...fresh(now), clients: [], leads: [], followUps: [], tickets: [], visitors: [], calls: [], chats: [], extensions: {}, autoAssign: { enabled: false, agentIds: [], nextIndex: 0 }, seq: 1 } : fresh(now)));
      setHydrated(true);
    })();
    return () => { active = false; };
  }, [ready, now, remoteMode, sessionId, hydrated]);

  useEffect(() => {
    if (!hydrated || !state || !ready) return;
    if (remoteMode && !sessionId) return;
    persistStoreState("crm", KEY, state, remoteMode, (server, sent) => setState((cur) => (cur === sent ? server : cur)));
  }, [hydrated, state, ready, remoteMode, sessionId]);

  // Pick up changes made by other people without a manual refresh.
  useEffect(() => {
    if (!hydrated || !remoteMode || !sessionId) return;
    return subscribeStoreState<State>("crm", remoteMode, (data) => setState(data));
  }, [hydrated, remoteMode, sessionId]);

  const update = useCallback((fn: (s: State) => State) => setState((s) => (s ? fn(s) : s)), []);

  // Only the Super Admin holds the Trash list, so only the Super Admin's screen clears what is older than 2 days.
  useEffect(() => {
    if (!isOwner || !state?.trash?.some((t) => !isFresh(t))) return;
    setState((s) => (s ? { ...s, trash: (s.trash ?? []).filter((t) => isFresh(t)) } : s));
  }, [isOwner, state?.trash]);

  const value = useMemo<Ctx | null>(() => {
    if (!state || !now) return null;
    const s = state;
    const nowDt = dt(now);
    const nextId = (prefix: string, list: { id: string }[], start: number) => {
      const nums = list.map((x) => Number(x.id.replace(/\D/g, ""))).filter((n) => !isNaN(n));
      return `${prefix}${Math.max(start, ...nums) + 1}`;
    };
    const ticketDue = (t: Ticket) => slaDue(parseDt(t.createdAt), t.priority, s.sla);

    return {
      ...s,
      today: ymd(now),
      now,
      nowDt,
      client: (id) => s.clients.find((c) => c.id === id),
      lead: (id) => s.leads.find((l) => l.id === id),
      ticket: (id) => s.tickets.find((t) => t.id === id),
      followUpsOf: (leadId) => s.followUps.filter((f) => f.leadId === leadId).sort((a, b) => a.at.localeCompare(b.at)),
      ticketDue,
      isOverdue: (t) => (t.status === "open" || t.status === "in_progress") && ticketDue(t) < now,

      saveClient: (c) => update((st) => ({ ...st, clients: st.clients.map((x) => (x.id === c.id ? c : x)) })),
      leadByPhone: (phone, exceptId) => s.leads.find((l) => l.id !== exceptId && samePhone(l.phone, phone)),
      clientByPhone: (phone, exceptId) => s.clients.find((c) => c.id !== exceptId && samePhone(c.phone, phone)),
      addClient: (c) => {
        if (s.clients.some((x) => samePhone(x.phone, c.phone))) return "";
        const id = nextId("C", s.clients, 100);
        update((st) => ({ ...st, clients: [{ ...c, id, createdAt: dt(new Date()), archived: false }, ...st.clients] }));
        return id;
      },
      importClients: (rows) => {
        let n = Math.max(100, ...s.clients.map((c) => Number(c.id.slice(1)) || 0));
        // Numbers that already exist (or repeat inside the file) are skipped.
        const seen = new Set(s.clients.map((c) => phoneKey(c.phone)));
        rows = rows.filter((r) => { const k = phoneKey(r.phone); if (!k || seen.has(k)) return false; seen.add(k); return true; });
        const added = rows.map((r) => ({ ...r, id: `C${++n}`, createdAt: dt(new Date()), archived: false }));
        update((st) => ({ ...st, clients: [...added, ...st.clients] }));
        return added.length;
      },
      archiveClient: (id, archived) => update((st) => ({ ...st, clients: st.clients.map((c) => (c.id === id ? { ...c, archived } : c)) })),
      deleteClient: (id) => update((st) => {
        const c = st.clients.find((x) => x.id === id);
        if (!c) return st;
        const links = { leads: st.leads.filter((l) => l.clientId === id).map((l) => l.id), tickets: st.tickets.filter((t) => t.clientId === id).map((t) => t.id) };
        const moved = moveToTrash(st, "clients", [id], "Client", (r: Client) => r.businessName || r.name, sessionId ?? "");
        const item = moved.trash?.[0];
        if (item) item.links = links;
        return {
          ...moved,
          leads: moved.leads.map((l) => (l.clientId === id ? { ...l, clientId: undefined } : l)),
          tickets: moved.tickets.map((t) => (t.clientId === id ? { ...t, clientId: undefined } : t)),
        };
      }),
      deleteLeads: (ids, by) => update((st) => moveToTrash(st, "leads", ids, "Lead", (r: Lead) => `${r.clientName}${r.businessName ? ` – ${r.businessName}` : ""} (${r.phone})`, by)),
      deleteTicket: (id, by) => update((st) => moveToTrash(st, "tickets", [id], "Complaint", (r: Ticket) => `${r.id} ${r.subject} – ${r.customerName}`, by)),
      repeatedLeadIds: (() => {
        const best = new Map<string, Lead>();
        const rank = (l: Lead) => (l.status === "new" ? 0 : 1);
        for (const l of s.leads) {
          const k = phoneKey(l.phone);
          if (!k) continue;
          const cur = best.get(k);
          if (!cur || rank(l) > rank(cur) || (rank(l) === rank(cur) && l.createdAt < cur.createdAt)) best.set(k, l);
        }
        return s.leads.filter((l) => { const k = phoneKey(l.phone); return !!k && best.get(k)!.id !== l.id; }).map((l) => l.id);
      })(),
      trashItems: (s.trash ?? []).filter((t) => isFresh(t)),
      restoreTrash: (trashId) => update((st) => {
        const item = (st.trash ?? []).find((t) => t.id === trashId);
        let next = restoreFromTrash(st, trashId);
        if (item?.links && item.list === "clients") {
          const cid = (item.record as Client).id;
          next = { ...next, leads: next.leads.map((l) => (item.links?.leads?.includes(l.id) && !l.clientId ? { ...l, clientId: cid } : l)), tickets: next.tickets.map((t) => (item.links?.tickets?.includes(t.id) && !t.clientId ? { ...t, clientId: cid } : t)) };
        }
        return next;
      }),
      purgeTrash: (trashId) => update((st) => ({ ...st, trash: trashId === "all" ? [] : (st.trash ?? []).filter((t) => t.id !== trashId) })),
      mergeClients: (fromId, intoId) => update((st) => ({
        ...st,
        clients: st.clients.filter((c) => c.id !== fromId),
        leads: st.leads.map((l) => (l.clientId === fromId ? { ...l, clientId: intoId } : l)),
        tickets: st.tickets.map((t) => (t.clientId === fromId ? { ...t, clientId: intoId } : t)),
      })),

      addLead: (l, byId) => {
        if (s.leads.some((x) => samePhone(x.phone, l.phone))) return "";
        const id = nextId("L", s.leads, 1000);
        let agentId = l.agentId || byId;
        let auto = s.autoAssign;
        if (!l.agentId && s.autoAssign.enabled && s.autoAssign.agentIds.length) {
          agentId = s.autoAssign.agentIds[s.autoAssign.nextIndex % s.autoAssign.agentIds.length];
          auto = { ...auto, nextIndex: (auto.nextIndex + 1) % auto.agentIds.length };
        }
        update((st) => ({ ...st, autoAssign: auto, leads: [{ ...l, id, agentId, status: "new", createdAt: dt(new Date()) }, ...st.leads] }));
        if (agentId !== byId) office?.notify({ to: agentId, text: `New lead for you: ${l.businessName || l.clientName} (${l.phone}).`, href: `/crm/leads/${id}`, kind: "lead" });
        return id;
      },
      updateLead: (id, patch) => {
        const old = s.leads.find((l) => l.id === id);
        update((st) => ({ ...st, leads: st.leads.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));
        if (old && patch.agentId && patch.agentId !== old.agentId) {
          office?.notify({ to: patch.agentId, text: `Lead moved to you: ${old.businessName || old.clientName}.`, href: `/crm/leads/${id}`, kind: "lead" });
        }
      },
      logFollowUp: (leadId, f, status, nextAt) => update((st) => ({
        ...st,
        followUps: [...st.followUps, { ...f, id: `F${leadId}-${st.seq}`, leadId }],
        leads: st.leads.map((l) => (l.id === leadId ? { ...l, status, nextFollowUpAt: status === "converted" || status === "lost" ? undefined : nextAt } : l)),
        seq: st.seq + 1,
      })),
      convertLead: (leadId) => {
        const l = s.leads.find((x) => x.id === leadId);
        if (!l) return "";
        if (l.clientId) return l.clientId;
        const existing = s.clients.find((c) => c.businessName.toLowerCase() === l.businessName.toLowerCase() && l.businessName);
        const id = existing?.id ?? nextId("C", s.clients, 100);
        update((st) => ({
          ...st,
          clients: existing ? st.clients : [{
            id, name: l.clientName, phone: l.phone, whatsapp: l.phone, cnic: "", city: l.city, address: "",
            businessName: l.businessName, businessPhone: "", businessAddress: "", createdAt: dt(new Date()), archived: false,
          }, ...st.clients],
          leads: st.leads.map((x) => (x.id === leadId ? { ...x, status: "converted", clientId: id, nextFollowUpAt: undefined } : x)),
        }));
        return id;
      },
      setAutoAssign: (a) => update((st) => ({ ...st, autoAssign: a })),

      addTicket: (t) => {
        const id = `T-${Math.max(2000, ...s.tickets.map((x) => Number(x.id.slice(2)) || 0)) + 1}`;
        update((st) => ({ ...st, tickets: [{ ...t, id, createdAt: dt(new Date()), status: "open", notes: [] }, ...st.tickets] }));
        if (t.assigneeId !== t.createdById) {
          office?.notify({ to: t.assigneeId, text: `New ${t.type.toLowerCase()} for you (${id}): ${t.subject} – ${t.customerName}.`, href: `/crm/complaints/${id}`, kind: "ticket" });
        }
        return id;
      },
      updateTicket: (id, patch) => {
        const old = s.tickets.find((t) => t.id === id);
        if (old && patch.assigneeId && patch.assigneeId !== old.assigneeId) {
          office?.notify({ to: patch.assigneeId, text: `Ticket ${id} given to you: ${old.subject}.`, href: `/crm/complaints/${id}`, kind: "ticket" });
        }
        update((st) => ({
        ...st,
        tickets: st.tickets.map((t) => (t.id === id ? {
          ...t, ...patch,
          resolvedAt: patch.status === "resolved" || patch.status === "closed" ? t.resolvedAt ?? dt(new Date()) : patch.status ? undefined : t.resolvedAt,
        } : t)),
        }));
      },
      addTicketNote: (id, note, status) => {
        const old = s.tickets.find((t) => t.id === id);
        if (old && (status === "resolved" || status === "closed") && old.createdById && old.createdById !== note.byId && old.createdById !== old.assigneeId) {
          office?.notify({ to: old.createdById, text: `Ticket ${id} you raised is ${status}: ${old.subject}.`, href: `/crm/complaints/${id}`, kind: "ticket" });
        }
        update((st) => ({
        ...st,
        tickets: st.tickets.map((t) => (t.id === id ? {
          ...t,
          notes: [...t.notes, { ...note, at: dt(new Date()) }],
          status: status ?? t.status,
          resolvedAt: status === "resolved" || status === "closed" ? t.resolvedAt ?? dt(new Date()) : t.resolvedAt,
        } : t)),
        }));
      },
      setSla: (p, r) => update((st) => ({ ...st, sla: { ...st.sla, [p]: r } })),

      addVisitor: (v) => {
        update((st) => ({
          ...st, visitors: [{ ...v, id: nextId("V-", st.visitors, 300), timeIn: v.timeIn ?? dt(new Date()) }, ...st.visitors],
        }));
        office?.notify({ to: v.meetToId, text: `Visitor waiting at reception: ${v.name} – ${v.purpose}.`, href: "/crm/visitors", kind: "visitor" });
      },
      checkOutVisitor: (id) => update((st) => ({ ...st, visitors: st.visitors.map((v) => (v.id === id ? { ...v, timeOut: dt(new Date()) } : v)) })),

      addCall: (c) => update((st) => ({ ...st, calls: [{ ...c, id: nextId("CL-", st.calls, 5000) }, ...st.calls] })),
      addChat: (c) => update((st) => ({ ...st, chats: [{ ...c, id: nextId("CH-", st.chats, 7000) }, ...st.chats] })),
      setExtension: (employeeId, ext) => update((st) => ({ ...st, extensions: { ...st.extensions, [employeeId]: ext } })),
      reset: () => {
        resetStoreState("crm", KEY, remoteMode).catch(() => {});
        setState(fresh(new Date()));
      },
    };
  }, [state, now, remoteMode, update, office]);

  return <CRMContext.Provider value={value}>{children}</CRMContext.Provider>;
}

export function useCRM(): Ctx | null {
  return useContext(CRMContext);
}
