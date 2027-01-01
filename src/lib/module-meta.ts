/**
 * Colour and one-line help text for each module, so every section is easy to recognise and explain.
 * Tailwind needs full class names written out, which is why each colour lists its classes in full.
 */
import type { Role } from "./roles";

export type Tone = "teal" | "sky" | "violet" | "rose" | "amber" | "emerald" | "indigo" | "orange" | "pink" | "blue" | "lime" | "slate";

export const TONE: Record<Tone, { chip: string; solid: string; soft: string; text: string; ring: string; navChip: string }> = {
  teal:    { chip: "bg-teal-100 text-teal-700",       solid: "bg-teal-500 text-white",    soft: "bg-teal-50",    text: "text-teal-700",    ring: "ring-teal-200",    navChip: "bg-teal-400/15 text-teal-300" },
  sky:     { chip: "bg-sky-100 text-sky-700",         solid: "bg-sky-500 text-white",     soft: "bg-sky-50",     text: "text-sky-700",     ring: "ring-sky-200",     navChip: "bg-sky-400/15 text-sky-300" },
  violet:  { chip: "bg-violet-100 text-violet-700",   solid: "bg-violet-500 text-white",  soft: "bg-violet-50",  text: "text-violet-700",  ring: "ring-violet-200",  navChip: "bg-violet-400/15 text-violet-300" },
  rose:    { chip: "bg-rose-100 text-rose-700",       solid: "bg-rose-500 text-white",    soft: "bg-rose-50",    text: "text-rose-700",    ring: "ring-rose-200",    navChip: "bg-rose-400/15 text-rose-300" },
  amber:   { chip: "bg-amber-100 text-amber-700",     solid: "bg-amber-500 text-white",   soft: "bg-amber-50",   text: "text-amber-700",   ring: "ring-amber-200",   navChip: "bg-amber-400/15 text-amber-300" },
  emerald: { chip: "bg-emerald-100 text-emerald-700", solid: "bg-emerald-500 text-white", soft: "bg-emerald-50", text: "text-emerald-700", ring: "ring-emerald-200", navChip: "bg-emerald-400/15 text-emerald-300" },
  indigo:  { chip: "bg-indigo-100 text-indigo-700",   solid: "bg-indigo-500 text-white",  soft: "bg-indigo-50",  text: "text-indigo-700",  ring: "ring-indigo-200",  navChip: "bg-indigo-400/15 text-indigo-300" },
  orange:  { chip: "bg-orange-100 text-orange-700",   solid: "bg-orange-500 text-white",  soft: "bg-orange-50",  text: "text-orange-700",  ring: "ring-orange-200",  navChip: "bg-orange-400/15 text-orange-300" },
  pink:    { chip: "bg-pink-100 text-pink-700",       solid: "bg-pink-500 text-white",    soft: "bg-pink-50",    text: "text-pink-700",    ring: "ring-pink-200",    navChip: "bg-pink-400/15 text-pink-300" },
  blue:    { chip: "bg-blue-100 text-blue-700",       solid: "bg-blue-600 text-white",    soft: "bg-blue-50",    text: "text-blue-700",    ring: "ring-blue-200",    navChip: "bg-blue-400/15 text-blue-300" },
  lime:    { chip: "bg-lime-100 text-lime-700",       solid: "bg-lime-600 text-white",    soft: "bg-lime-50",    text: "text-lime-700",    ring: "ring-lime-200",    navChip: "bg-lime-400/15 text-lime-300" },
  slate:   { chip: "bg-slate-100 text-slate-700",     solid: "bg-slate-600 text-white",   soft: "bg-slate-50",   text: "text-slate-700",   ring: "ring-slate-200",   navChip: "bg-white/10 text-white/70" },
};

export const MODULE_TONE: Record<string, Tone> = {
  dashboard: "teal",
  requests: "indigo",
  notices: "orange",
  "settings/billing": "slate",
  "crm/clients": "sky",
  "crm/leads": "violet",
  "crm/complaints": "rose",
  "crm/visitors": "amber",
  "crm/calls-chats": "emerald",
  "crm/invoices": "indigo",
  "crm/services": "teal",
  "crm/recoveries": "orange",
  "crm/vouchers": "pink",
  "hrm/employees": "blue",
  "hrm/attendance": "emerald",
  "hrm/payroll": "lime",
  "hrm/tasks": "violet",
  "hrm/projects": "indigo",
  "hrm/inventory": "orange",
  "hrm/expenses": "rose",
  "hrm/dues": "amber",
  "hrm/approvals": "teal",
  "hrm/benefits": "pink",
  "hrm/letters": "sky",
  "settings/roles": "slate",
  "settings/policy": "slate",
  reports: "violet",
  help: "sky",
  "settings/audit": "slate",
  "settings/backups": "emerald",
  "settings/trash": "rose",
  "settings/import": "amber",
};

/** One simple sentence per page: what it is for. A role-specific line wins over the general one. */
export const MODULE_HELP: Record<string, { all?: string } & Partial<Record<Role, string>>> = {
  "hrm/payroll": {
    all: "Monthly payroll and salary slips. Accounts prepares it, the Super Admin approves, then every employee sees their own slip.",
    superadmin: "Check the month's figures, then Approve & publish. Slips go to every employee and advance instalments are marked recovered.",
  },
  "hrm/dues": {
    all: "Advances and loans to staff. The monthly instalment is deducted from salary automatically until it is cleared.",
  },
  "hrm/benefits": {
    all: "Monthly allowances – health care, travel, residence – added to the salary slip.",
  },
  "hrm/letters": {
    all: "Official letters. Fine letters are deducted in payroll; promotion updates the salary; termination makes the employee In-Active.",
  },
  notices: {
    all: "Announcements from the management. New notices also appear in your bell.",
    superadmin: "Post announcements for all staff. Pin important ones to the top.",
    admin: "Post announcements for all staff. Pin important ones to the top.",
  },
  reports: {
    all: "Month-by-month numbers: attendance, leads, tickets, billing, payroll and expenses. Pick a month, then download CSV or print.",
    employee: "Your own numbers for the month – attendance, leads and tickets.",
  },
  help: {
    all: "Short how-to guides for the things you do every day. Ask your supervisor if something is not clear.",
  },
  "settings/audit": {
    all: "Who did what, and when. Money and settings changes keep the old and the new value. Nothing here can be edited or deleted.",
  },
  "settings/backups": {
    all: "A full copy of the portal is saved every night at 2 AM to a separate cloud. Daily copies are kept 90 days and monthly copies 7 years.",
  },
  "settings/trash": {
    all: "Deleted leads, clients, complaints, tasks, projects, expenses and inventory wait here for 2 days. Restore one, or delete it for good.",
  },
  "settings/import": {
    all: "Add many employees or clients at once from a CSV file. Download the template, fill it in Excel, then upload it.",
  },
  "settings/billing": {
    all: "Company details, bank accounts, tax, terms & conditions, discount limits and who approves cancellations and instalments. These appear on every quotation and invoice.",
  },
  "crm/invoices": {
    all: "Make a quotation first. When the client agrees, turn it into an invoice. Invoices can't be deleted – ask for cancellation with a reason.",
  },
  "crm/recoveries": {
    all: "Money still to be received on invoices, by who is responsible. Red = instalment date passed.",
  },
  "crm/vouchers": {
    all: "One-time discount vouchers linked to the customer's phone number. Each voucher has its own code and expiry date.",
  },
  requests: {
    all: "Ask anyone in the office for something – an advance, a purchase, a decision. Attach files, discuss, forward, then mark it Resolved or Closed.",
    admin: "Every internal request in the office and its full discussion. You act on the ones sent to you.",
    superadmin: "Every internal request and its full discussion. See what is being asked, who has it now and what was said.",
  },
  "crm/clients": {
    all: "Your customers. Tap a client to see everything about them – leads, complaints, calls and chats.",
    employee: "Customers you work with. Tap one to see their details and history.",
  },
  "crm/leads": {
    all: "People who may become customers. Open a lead, call or chat with them, then write what they said.",
    employee: "Your leads. Start with “Due today”: call each one, then write what they said and set the next date.",
  },
  "crm/complaints": {
    all: "Customer complaints, questions and requests. Each one has a deadline – red means it is late.",
    employee: "Complaints given to you. Fix the red ones first, write what you did, then mark them Resolved.",
  },
  "crm/visitors": {
    all: "Everyone who comes to the office. Tap “Visitor IN” when they arrive and “OUT” when they leave.",
    employee: "People who came to meet you today.",
  },
  "crm/calls-chats": {
    all: "A record of every customer call and chat. Tap “Log call” after each call. Your name is added for you.",
  },
  "hrm/employees": {
    all: "All staff. Tap a name to see or edit their details and documents.",
    employee: "Your details. To change your phone or address, tap “Request a change”.",
  },
  "crm/services": {
    all: "The approved price list. Use these rates in every quotation and invoice.",
  },
  "settings/roles": {
    all: "Choose what each employee can see and do. Pick a profile, then customise one person if needed.",
  },
  "settings/policy": {
    all: "The office rules. Change anything, check the salary preview, then tap “Save changes”.",
  },
  "hrm/attendance": {
    all: "Who came, who was late and who is on leave. Leave and correction requests wait for you here.",
    employee: "Check in when you arrive and check out when you leave. Apply for leave here too.",
  },
  "hrm/tasks": {
    all: "Daily tasks and numeric targets for staff. Open a task to post a work update or change its progress.",
    employee: "Your tasks and targets. Tap one to update progress or mark it completed.",
  },
  "hrm/projects": {
    all: "Client projects, milestone checklists and delivery status. Final delivery closure requires Super Admin approval.",
    employee: "Projects assigned to you or your team. Tick milestones as you complete them and log progress updates.",
  },
  "hrm/inventory": {
    all: "Company assets, stock levels and who holds which item. New stock needs Super Admin approval.",
    employee: "Laptops, equipment and items currently issued to you.",
  },
  "hrm/expenses": {
    all: "Office expenses and staff claims against the monthly budget. Above the limit goes to the Super Admin.",
    employee: "Submit expense claims with receipts and track when they are approved and paid.",
  },
};
