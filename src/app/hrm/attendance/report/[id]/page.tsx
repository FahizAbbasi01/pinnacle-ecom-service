"use client";

import Link from "next/link";
import { use, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Lock, Printer } from "lucide-react";
import { useHR } from "@/components/hr-store";
import { useActor } from "@/components/crm/common";
import { useQueryAction } from "@/components/quick-actions";
import { StatusBadge } from "@/components/hr/common";
import { Button, Loading } from "@/components/forms";
import { Card } from "@/components/ui";
import { fmtDate, fmtHours, fmtTime, hoursBetween, monthDays, parseYmd } from "@/lib/dates";
import { shiftText } from "@/lib/policy";
import type { DayStatus } from "@/lib/hr-types";

/** One employee's attendance for one month, day by day – made to be printed or saved as PDF. */
export default function AttendanceReport({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const hr = useHR();
  const { inScope } = useActor();
  const [ym, setYm] = useState<{ y: number; m: number } | null>(null);
  useQueryAction("m", (v) => { const [y, m] = v.split("-").map(Number); if (y && m) setYm({ y, m: m - 1 }); });

  if (!hr) return <Loading />;
  const e = hr.employee(id);
  if (!e || !inScope("hrm/attendance", [id])) {
    return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />You don&apos;t have access to this report.</div></Card>;
  }
  const t = parseYmd(hr.today);
  const cur = ym ?? { y: t.getFullYear(), m: t.getMonth() };
  const shift = (n: number) => { const d = new Date(cur.y, cur.m + n, 1); setYm({ y: d.getFullYear(), m: d.getMonth() }); };
  const isCurrent = cur.y === t.getFullYear() && cur.m === t.getMonth();
  const days = monthDays(cur.y, cur.m);
  const rows = days.map((d) => {
    const s = hr.statusOf(id, d);
    const status: DayStatus = d === hr.today && s === "absent" ? "upcoming" : s;
    const p = hr.punchOf(id, d);
    return { d, status, p, hours: hoursBetween(p?.checkIn, p?.checkOut), holiday: hr.holidays.find((h) => h.date === d)?.name };
  });
  const count = (s: DayStatus) => rows.filter((r) => r.status === s).length;
  const totalHours = rows.reduce((a, r) => a + r.hours, 0);
  const monthName = new Date(cur.y, cur.m).toLocaleDateString("en-PK", { month: "long", year: "numeric" });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Link href={`/hrm/employees/${id}`} className="mr-auto flex items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> {e.name}</Link>
        <Button variant="secondary" size="sm" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={14} /></Button>
        <span className="w-36 text-center text-sm font-semibold text-navy-900">{monthName}</span>
        <Button variant="secondary" size="sm" disabled={isCurrent} onClick={() => shift(1)} aria-label="Next month"><ChevronRight size={14} /></Button>
        <Button onClick={() => window.print()}><Printer size={14} /> Print / Save PDF</Button>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-navy-100 pb-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-brand-600">Monthly attendance report</div>
            <h1 className="text-xl font-bold text-navy-900">{e.name}</h1>
            <div className="text-[13px] text-slate-500">{e.designation} · {e.department} · {e.id}</div>
          </div>
          <div className="text-right text-[13px]">
            <div className="font-bold text-navy-900">{monthName}</div>
            <div className="text-xs text-slate-500">Shift {shiftText()}</div>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {([["Present", count("present"), "text-emerald-700"], ["Late", count("late"), "text-amber-700"], ["Absent", count("absent"), "text-rose-700"],
            ["On leave", count("leave"), "text-sky-700"], ["Holidays", count("holiday"), "text-brand-700"], ["Hours", Math.round(totalHours), "text-navy-900"]] as const).map(([l, n, c]) => (
            <div key={l} className="rounded-xl bg-navy-50/70 px-3 py-2 text-center">
              <div className="text-[11px] text-slate-500">{l}</div>
              <div className={`tabular text-lg font-bold ${c}`}>{n}</div>
            </div>
          ))}
        </div>

        <table className="w-full text-left text-[12.5px]">
          <thead className="bg-navy-900 text-[11px] text-white">
            <tr>
              <th className="px-2 py-1.5 font-semibold">Date</th>
              <th className="px-2 py-1.5 font-semibold">Day</th>
              <th className="px-2 py-1.5 font-semibold">Check in</th>
              <th className="px-2 py-1.5 font-semibold">Check out</th>
              <th className="px-2 py-1.5 font-semibold">Hours</th>
              <th className="px-2 py-1.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-50">
            {rows.map((r) => (
              <tr key={r.d} className={r.status === "off" || r.status === "holiday" ? "bg-slate-50 text-slate-400" : ""}>
                <td className="tabular px-2 py-1">{fmtDate(r.d, { day: "2-digit", month: "short" })}</td>
                <td className="px-2 py-1">{parseYmd(r.d).toLocaleDateString("en-PK", { weekday: "short" })}</td>
                <td className="tabular px-2 py-1">{fmtTime(r.p?.checkIn)}</td>
                <td className="tabular px-2 py-1">{r.p?.checkIn && !r.p.checkOut && r.d < hr.today ? <span className="text-rose-600">Missing</span> : fmtTime(r.p?.checkOut)}</td>
                <td className="tabular px-2 py-1">{fmtHours(r.hours)}</td>
                <td className="px-2 py-1">{r.holiday ? <span className="text-xs font-semibold text-brand-700">{r.holiday}</span> : r.status === "upcoming" ? "—" : <StatusBadge status={r.status} />}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-10 hidden grid-cols-3 gap-6 text-center text-xs text-slate-500 print:grid">
          {["Employee", "Supervisor", "HR / Admin"].map((x) => (
            <div key={x}><div className="mb-1 h-10 border-b border-navy-900" />{x} signature</div>
          ))}
        </div>
      </Card>
    </>
  );
}
