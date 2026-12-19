import { NextResponse } from "next/server";
import { appendAudit, isSupabaseConfigured, readStore, writeStore } from "@/lib/supabase-server";
import { dt, ymd } from "@/lib/dates";
import { monthLabel, prevMonth, type PayrollRun } from "@/lib/payroll-types";
import type { Notification, Policy } from "@/lib/office-types";

type PayrollState = { runs: PayrollRun[]; [k: string]: unknown };
type OfficeState = { policy: Policy; notifications: Notification[]; seq: number; [k: string]: unknown };

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Set CRON_SECRET in Vercel." }, { status: 503 });
  }
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, reason: "Supabase not configured" });
  }
  try {
    const now = new Date();
    const today = ymd(now);
    const month = prevMonth(today.slice(0, 7));
    const payroll = await readStore<PayrollState>("payroll");
    const office = await readStore<OfficeState>("office");
    const payrollDay = office?.policy?.payrollDay ?? 10;

    if (Number(today.slice(8, 10)) < payrollDay) {
      return NextResponse.json({ ok: true, skipped: "Before payroll day" });
    }
    if (month < (office?.policy?.startDate ?? "").slice(0, 7)) {
      return NextResponse.json({ ok: true, skipped: "Before the portal start date" });
    }
    if (!payroll) {
      return NextResponse.json({ ok: true, skipped: "Payroll not initialized" });
    }
    const hrState = await readStore<{ employees?: { filingStatus?: string }[] }>("hr");
    if ((hrState?.employees ?? []).filter((e) => e.filingStatus === "Active").length < 2) {
      return NextResponse.json({ ok: true, skipped: "No staff to pay yet" });
    }
    if (payroll.runs.some((r) => r.month === month)) {
      return NextResponse.json({ ok: true, skipped: "Already generated", month });
    }

    const updatedPayroll: PayrollState = {
      ...payroll,
      runs: [...payroll.runs, { month, auto: true, createdBy: "system", createdAt: dt(now), emp: {} }],
    };
    await writeStore("payroll", updatedPayroll, "system");

    if (office) {
      const n: Notification = {
        id: `N${office.seq}`,
        to: "role:superadmin",
        text: `Salaries for ${monthLabel(month)} were generated automatically and are waiting for your approval.`,
        href: `/hrm/payroll?m=${month}`,
        at: dt(now),
        kind: "payroll",
        readBy: [],
      };
      await writeStore("office", {
        ...office,
        seq: office.seq + 1,
        notifications: [n, ...office.notifications].slice(0, 300),
      }, "system");
    }

    await appendAudit("system", "payroll", "cron_generate", `Generated ${month} payroll run`);
    return NextResponse.json({ ok: true, generated: month });
  } catch {
    return NextResponse.json({ error: "Payroll cron failed." }, { status: 500 });
  }
}
