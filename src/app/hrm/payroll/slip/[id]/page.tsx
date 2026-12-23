"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { ArrowLeft, Lock, Printer } from "lucide-react";
import { usePayroll } from "@/components/payroll-store";
import { useBilling } from "@/components/billing-store";
import { useHR } from "@/components/hr-store";
import { useRole } from "@/components/role-context";
import { Letterhead, Paper } from "@/components/billing/common";
import { Button, Loading } from "@/components/forms";
import { Card } from "@/components/ui";
import { CODES, SALARY_STATUS, monthLabel, prevMonth, type PayLine } from "@/lib/payroll-types";
import { fmtDate, ymd } from "@/lib/dates";
import { pkr } from "@/lib/format";

export default function SlipPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const p = usePayroll();
  const b = useBilling();
  const hr = useHR();
  const r = useRole();
  const [month, setMonth] = useState("");
  useEffect(() => {
    if (!r.now) return;
    setMonth(new URLSearchParams(window.location.search).get("m") ?? prevMonth(ymd(r.now).slice(0, 7)));
  }, [r.now]);

  if (!p || !b || !hr || !month) return <Loading />;
  const run = p.run(month);
  const emp = run?.emp[id];
  const published = !!emp?.approved;
  const own = id === r.me;
  const allowed = (r.seesSalary && r.can("hrm/payroll", 2)) || (own && published);
  if (!allowed) return <Card><div className="flex flex-col items-center py-12 text-sm text-slate-600"><Lock className="mb-2 text-slate-300" />{own ? "This salary slip is not published yet." : "You can't see this salary slip."}</div></Card>;
  const row = p.rowFor(month, id);
  const e = hr.employee(id);
  if (!row || !e) return <Card><div className="py-12 text-center text-sm text-slate-600">No salary for this employee in {monthLabel(month)}.</div></Card>;

  // Deductions in a fixed order: Retention, Miscellaneous, Advances / Loans, Fines.
  const order = ["RET", "MISC", "ADV", "F-051"];
  const deductions = [...row.deductions].sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));

  return (
    <>
      <div className="mb-3 flex items-center gap-3 print:hidden">
        <Link href={r.seesSalary ? `/hrm/payroll?m=${month}` : "/hrm/payroll"} className="flex items-center gap-1 text-xs font-medium text-navy-700/60 hover:text-navy-900"><ArrowLeft size={13} /> Payroll</Link>
        <Button size="sm" variant="secondary" className="ml-auto" onClick={() => window.print()} data-keep><Printer size={14} /> Print / PDF</Button>
      </div>
      {!published && <div className="mx-auto mb-3 max-w-[820px] rounded-xl bg-amber-50 px-4 py-2 text-center text-[13px] font-semibold text-amber-800 ring-1 ring-amber-200">DRAFT – not approved yet. Figures may change.</div>}
      <Paper>
        <Letterhead s={b.settings} title="SALARY SLIP" number={monthLabel(month)} />
        <div className="mt-5 grid gap-x-8 gap-y-1 text-[13px] sm:grid-cols-2">
          <Row k="Employee" v={`${e.name} (${e.id})`} />
          <Row k="Designation" v={row.designation} />
          <Row k="Department" v={row.department} />
          <Row k="CNIC" v={e.cnic} />
          <Row k="Bank" v={`${row.bank.name} – ${row.bank.account}`} />
          <Row k="IBAN" v={row.bank.iban || "—"} />
          <Row k="Approved on" v={published ? fmtDate(emp!.approved!.at.slice(0, 10)) : "—"} />
          <Row k="Salary status" v={SALARY_STATUS[emp?.status ?? "creation"].label} />
        </div>

        <div className="mt-4 grid grid-cols-5 gap-2 text-center text-[12px]">
          {[["Working days", row.days.working], ["Present", row.days.present], ["Late", row.days.late], ["Absent", row.days.absent], ["Leave", row.days.leave]].map(([k, v]) => (
            <div key={k as string} className="rounded-lg bg-navy-50/60 py-1.5"><div className="text-[10px] uppercase tracking-wider text-slate-500">{k}</div><div className="tabular text-base font-bold">{v}</div></div>
          ))}
        </div>

        {row.shortLeave && (
          <p className="mt-2 rounded-lg bg-navy-50/60 px-3 py-2 text-[12px] text-slate-600">
            <span className="font-semibold text-navy-800">Short leave: {row.shortLeave.count} approved this month</span> ({row.shortLeave.allowed} allowed) · no late or early check-out deduction on those days
            {row.shortLeave.count > row.shortLeave.allowed ? <span className="font-semibold text-amber-700"> · {row.shortLeave.count - row.shortLeave.allowed} more than allowed</span> : null}
            <span className="block text-[11px] text-slate-500">{row.shortLeave.items.map((i) => `${fmtDate(i.date, { day: "numeric", month: "short" })} ${i.hours}`.trim()).join(" · ")}</span>
          </p>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Table title="Earnings" lines={row.earnings} total={row.gross} totalLabel="Gross salary" />
          <Table title="Deductions" lines={deductions} total={row.totalDeductions} totalLabel="Total deductions" red />
        </div>

        <div className="mt-5 flex items-center justify-between rounded-xl bg-navy-900 px-5 py-4 text-white">
          <span className="text-sm font-semibold">Net salary payable</span>
          <span className="tabular text-2xl font-extrabold">{pkr(row.net)}</span>
        </div>
        {(emp?.corrections.length ?? 0) > 0 && <p className="mt-2 text-[11px] text-slate-500">Corrected on {fmtDate(emp!.corrections[emp!.corrections.length - 1].at.slice(0, 10))}.</p>}

        <div className="mt-10 grid grid-cols-2 gap-10 text-[11px] text-slate-500">
          <div className="border-t border-navy-200 pt-1">Prepared by Accounts</div>
          <div className="border-t border-navy-200 pt-1 text-right">Authorised signature</div>
        </div>
        <p className="mt-4 text-center text-[11px] text-slate-500">This is a computer-generated salary slip. For any query contact the Accounts department.</p>
        <div className="mt-2 text-center text-[11px] italic text-brand-700">{b.settings.company.name} — {b.settings.company.tagline}</div>
      </Paper>
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-3 border-b border-navy-50 py-1"><span className="text-slate-500">{k}</span><span className="text-right font-semibold">{v}</span></div>;
}

function Table({ title, lines, total, totalLabel, red }: { title: string; lines: PayLine[]; total: number; totalLabel: string; red?: boolean }) {
  return (
    <div className="rounded-xl ring-1 ring-navy-100">
      <div className={`rounded-t-xl px-3 py-2 text-[11px] font-bold uppercase tracking-wider ${red ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{title}</div>
      <table className="w-full text-[13px]">
        <tbody>
          {lines.length === 0 && <tr><td className="px-3 py-1.5 text-slate-400">None</td></tr>}
          {lines.map((l, i) => (
            <tr key={i} className="border-b border-navy-50 align-top">
              <td className="w-16 py-1.5 pl-3 text-[10px] font-semibold text-slate-400">{/\d/.test(l.code) ? l.code : ""}</td>
              <td className="py-1.5 pr-2">
                {l.code === "RET" || l.code === "MISC" || l.code === "ADV" ? CODES[l.code].name : l.label}
                {l.code === "RET" && l.note ? <div className="text-[10px] text-slate-400">{l.note}</div>
                  : l.code === "ADV" ? <div className="text-[10px] text-slate-400">{l.label}</div>
                  : l.code === "F-051" && l.note ? <div className="text-[10px] text-slate-400">{l.note}</div>
                  : l.code === "BE-061" && l.note ? <div className="text-[10px] text-slate-400">{l.note}</div> : null}
              </td>
              <td className="tabular px-3 py-1.5 text-right">{pkr(l.amount)}</td>
            </tr>
          ))}
          <tr className="font-bold"><td /><td className="py-2">{totalLabel}</td><td className="tabular px-3 py-2 text-right">{pkr(total)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
