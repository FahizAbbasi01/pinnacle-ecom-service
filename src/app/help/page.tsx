"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, LifeBuoy } from "lucide-react";
import { useRole } from "@/components/role-context";
import { useActor, SearchInput } from "@/components/crm/common";
import { Loading } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";

/** Short how-to guides. Each shows only to people who can open that module. */
type Guide = { module?: string; title: string; steps: string[]; href?: string };

const GUIDES: Guide[] = [
  { title: "Sign in and check in", steps: ["Open the portal link and sign in with your Employee ID and password.", "Tap Check in when you reach the office, and Check out before you leave.", "Forgot your password? Ask the Super Admin – you can't reset it yourself."], href: "/" },
  { module: "hrm/attendance", title: "Ask for leave or fix your attendance", steps: ["Open Attendance and tap Apply for leave.", "Pick the dates and type, write the reason, then Send.", "Your supervisor approves first, then the management. You get a bell alert either way.", "Forgot to check in? Use Request a correction on that day."], href: "/hrm/attendance" },
  { module: "requests", title: "Send a request (advance, purchase, decision)", steps: ["Open Requests and tap New request.", "Pick the category, choose who it goes to, write the details and attach files.", "Talk in the discussion. The receiver can Forward it, or mark it Resolved or Closed."], href: "/requests" },
  { module: "crm/leads", title: "Work your leads", steps: ["Open Leads and start with “Due today”.", "Call or chat, then write what they said and set the next follow-up date.", "When they agree, mark the lead Converted and make a quotation."], href: "/crm/leads" },
  { module: "crm/complaints", title: "Handle a ticket", steps: ["Open Tickets. Red ones are late – do those first.", "Write what you did in the notes.", "Mark it Resolved when the customer is happy, or assign it to the right person."], href: "/crm/complaints" },
  { module: "crm/calls-chats", title: "Log a call or chat", steps: ["After every customer call or WhatsApp chat, tap Log call.", "Pick the client and purpose and write a short note. Your name is added for you."], href: "/crm/calls-chats" },
  { module: "crm/visitors", title: "Record a visitor", steps: ["Tap Visitor IN when someone arrives and choose who they are meeting.", "Tap OUT when they leave."], href: "/crm/visitors" },
  { module: "crm/invoices", title: "Quotation → invoice → payment", steps: ["Make a quotation from the price list. Discounts above your limit are blocked.", "Send it to the client. When they agree, tap Convert to invoice – instalments 20/50/30 are set for you.", "Accounts records each payment and a receipt is made. The salesperson gets a bell alert.", "Invoices can never be deleted – use Request cancellation with a reason."], href: "/crm/invoices" },
  { module: "crm/vouchers", title: "Use a discount voucher", steps: ["Ask the customer for the voucher code.", "On the quotation, enter the code – it checks the phone number and the expiry date.", "Each voucher works only once."], href: "/crm/vouchers" },
  { module: "hrm/expenses", title: "Claim an expense", steps: ["Open Expenses and tap Add expense.", "Attach the receipt photo. Your supervisor and then management approve it.", "Approved claims are paid by Accounts."], href: "/hrm/expenses" },
  { module: "hrm/tasks", title: "Tasks and projects", steps: ["See the tasks given to you, with due dates.", "Update the status as you work and add a comment when it is done."], href: "/hrm/tasks" },
  { module: "hrm/payroll", title: "Your salary slip", steps: ["Your slip appears after the Super Admin approves the month's payroll.", "The status card shows Created, Disbursed, On hold and so on.", "If your salary is on hold or frozen you can tap Appeal – it goes to the Admin as a request."], href: "/hrm/payroll" },
  { module: "reports", title: "Monthly reports", steps: ["Open Reports and pick the month.", "Switch tabs for attendance, sales, tickets and more.", "Tap CSV to open it in Excel, or Print for a paper copy."], href: "/reports" },
  { module: "settings/roles", title: "Give someone access", steps: ["Open Roles & Access and pick the employee.", "Choose a profile (Sales, Support, Supervisor…) and change single modules if needed.", "To stop someone signing in, Suspend their login."], href: "/settings/roles" },
  { module: "settings/backups", title: "Backups", steps: ["A full copy is saved every night at 2 AM. Check the Backups page shows a green tick.", "If a backup fails you get a bell alert – tell your developer the same day.", "Download a copy any time with Download current data."], href: "/settings/backups" },
  { module: "settings/import", title: "Add many employees or clients", steps: ["Open Import Data and download the template.", "Fill it in Excel, save as CSV and upload. Bad rows are listed so you can fix and re-upload just those."], href: "/settings/import" },
];

export default function HelpPage() {
  const r = useRole();
  const a = useActor();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(0);
  if (!r.now) return <Loading />;
  const list = GUIDES.filter((g) => (!g.module || a.can(g.module)) && (!q || `${g.title} ${g.steps.join(" ")}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHeader title="Help & Training" subtitle="Short guides for your daily work" />
      <div className="mb-3 w-full sm:w-80"><SearchInput value={q} onChange={setQ} placeholder="Search help…" /></div>
      <Card bodyClass="p-0">
        <ul className="divide-y divide-navy-50">
          {list.map((g, i) => (
            <li key={g.title}>
              <button type="button" onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-navy-50/40">
                <LifeBuoy size={16} className="shrink-0 text-sky-500" />
                <span className="flex-1 text-[14px] font-semibold text-navy-900">{g.title}</span>
                <ChevronDown size={16} className={`text-slate-400 transition ${open === i ? "rotate-180" : ""}`} />
              </button>
              {open === i && (
                <div className="px-4 pb-4 pl-11">
                  <ol className="list-decimal space-y-1 pl-4 text-[13px] text-slate-700">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                  {g.href && <Link href={g.href} className="mt-2 inline-block text-xs font-semibold text-teal-700 hover:underline">Open this page →</Link>}
                </div>
              )}
            </li>
          ))}
          {list.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-500">Nothing found</li>}
        </ul>
      </Card>
      <p className="mt-3 text-xs text-slate-500">Still stuck? Send a request to your supervisor or the Admin from the Requests page.</p>
    </>
  );
}
