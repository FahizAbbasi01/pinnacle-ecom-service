"use client";

import { Badge } from "../ui";
import type { HRLetter, LetterType } from "@/lib/payroll-types";

export const LETTER_COLOR: Record<LetterType, Parameters<typeof Badge>[0]["color"]> = { Offer: "brand", Warning: "amber", Fine: "red", Promotion: "green", Termination: "gray", Other: "gray" };

export function LetterStatus({ l }: { l: HRLetter }) {
  return l.status === "issued" ? <Badge color="green">Issued</Badge> : l.status === "pending_sa" ? <Badge color="amber">With Super Admin</Badge> : <Badge color="red">Not approved</Badge>;
}
