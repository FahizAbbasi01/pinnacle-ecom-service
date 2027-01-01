"use client";

import { useState } from "react";
import type { Client } from "@/lib/crm-types";
import { Button, Field, Input, Modal, Textarea } from "../forms";
import { CNIC_RE, PHONE_RE, formatCnic, formatPhone } from "./common";

export type ClientDraft = Omit<Client, "id" | "createdAt" | "archived">;

export const emptyClient: ClientDraft = {
  name: "", phone: "", whatsapp: "", cnic: "", city: "Lahore", address: "", businessName: "", businessPhone: "", businessAddress: "",
};

export function validateClient(c: ClientDraft) {
  const e: Record<string, string> = {};
  if (!c.name.trim()) e.name = "Customer name is required";
  if (!PHONE_RE.test(c.phone)) e.phone = "Use format 0300-1234567";
  if (c.whatsapp && !PHONE_RE.test(c.whatsapp)) e.whatsapp = "Use format 0300-1234567";
  if (c.cnic && !CNIC_RE.test(c.cnic)) e.cnic = "Use format 35202-1234567-1";
  if (!c.city.trim()) e.city = "City is required";
  return e;
}

export function ClientFormModal({ initial, title, onSave, onClose, phoneTaken }: {
  initial: ClientDraft; title: string; onSave: (c: ClientDraft) => void; onClose: () => void;
  /** Returns a message when this number already belongs to another client. */
  phoneTaken?: (phone: string) => string | undefined;
}) {
  const [c, setC] = useState(initial);
  const [tried, setTried] = useState(false);
  const check = (x: ClientDraft) => { const e = validateClient(x); if (!e.phone) { const m = phoneTaken?.(x.phone); if (m) e.phone = m; } return e; };
  const errors = tried ? check(c) : {};
  const set = (k: keyof ClientDraft, v: string) => setC({ ...c, [k]: v });

  return (
    <Modal
      wide
      title={title}
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={() => { setTried(true); if (!Object.keys(check(c)).length) onSave(c); }}>Save client</Button>
      </>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Customer name *" error={errors.name}><Input value={c.name} invalid={!!errors.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Customer CNIC #" error={errors.cnic}><Input value={c.cnic} invalid={!!errors.cnic} inputMode="numeric" placeholder="35202-1234567-1" onChange={(e) => set("cnic", formatCnic(e.target.value))} /></Field>
        <Field label="Customer contact # *" error={errors.phone}><Input value={c.phone} invalid={!!errors.phone} inputMode="tel" placeholder="0300-1234567" onChange={(e) => set("phone", formatPhone(e.target.value))} /></Field>
        <Field label="Customer WhatsApp #" error={errors.whatsapp}>
          <div className="flex gap-2">
            <Input value={c.whatsapp} invalid={!!errors.whatsapp} inputMode="tel" placeholder="0300-1234567" onChange={(e) => set("whatsapp", formatPhone(e.target.value))} />
            <Button type="button" variant="secondary" size="sm" className="shrink-0" onClick={() => set("whatsapp", c.phone)}>Same</Button>
          </div>
        </Field>
        <Field label="Customer city *" error={errors.city}><Input value={c.city} invalid={!!errors.city} onChange={(e) => set("city", e.target.value)} /></Field>
        <Field label="Address"><Input value={c.address} onChange={(e) => set("address", e.target.value)} /></Field>
        <div className="mt-2 text-xs font-bold uppercase tracking-wider text-brand-600 sm:col-span-2">Business</div>
        <Field label="Business name"><Input value={c.businessName} onChange={(e) => set("businessName", e.target.value)} /></Field>
        <Field label="Business contact #"><Input value={c.businessPhone} inputMode="tel" onChange={(e) => set("businessPhone", e.target.value)} /></Field>
        <Field label="Business address" className="sm:col-span-2"><Textarea rows={2} value={c.businessAddress} onChange={(e) => set("businessAddress", e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
