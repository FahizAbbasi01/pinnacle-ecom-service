/**
 * SAMPLE DATA LAYER
 * -----------------
 * Every dashboard reads through the functions in this file. When the database is ready,
 * replace the bodies of these functions with Supabase (or any API) queries and keep the
 * return types the same. Nothing in the UI needs to change.
 */
import type {
  Employee, AttendanceRecord, Lead, FollowUp, Ticket, Visitor,
  ApprovalRequest, Task, Project, FinanceSummary, Notice, LeadSource,
} from "./types";

/** The signed-in employee in Employee view (sample). */
export const CURRENT_EMPLOYEE_ID = "E07";

export const EMPLOYEES: Employee[] = [
  { id: "E01", name: "Imran Qureshi", department: "Operations", designation: "CEO" },
  { id: "E02", name: "Sana Malik", department: "HR", designation: "Admin Manager" },
  { id: "E03", name: "Usman Tariq", department: "Sales", designation: "Sales Lead" },
  { id: "E04", name: "Ayesha Raza", department: "Support", designation: "Support Lead" },
  { id: "E05", name: "Hamza Sheikh", department: "Sales", designation: "Sales Officer" },
  { id: "E06", name: "Fatima Noor", department: "Accounts", designation: "Accountant" },
  { id: "E07", name: "Bilal Ahmed", department: "Sales", designation: "Sales Officer" },
  { id: "E08", name: "Zainab Iqbal", department: "Support", designation: "Support Officer" },
  { id: "E09", name: "Ali Hassan", department: "Operations", designation: "Project Officer" },
  { id: "E10", name: "Maryam Javed", department: "Reception", designation: "Front Desk" },
  { id: "E11", name: "Owais Khan", department: "Sales", designation: "Sales Officer" },
  { id: "E12", name: "Hira Aslam", department: "Support", designation: "Support Officer" },
  { id: "E13", name: "Faisal Mehmood", department: "Operations", designation: "Project Officer" },
  { id: "E14", name: "Rabia Saeed", department: "Accounts", designation: "Billing Officer" },
  { id: "E15", name: "Kashif Ali", department: "Sales", designation: "Sales Officer" },
  { id: "E16", name: "Mahnoor Abbas", department: "Support", designation: "Support Officer" },
  { id: "E17", name: "Saad Rehman", department: "Operations", designation: "Store Keeper" },
  { id: "E18", name: "Iqra Shahid", department: "Sales", designation: "Intern" },
  { id: "E19", name: "Talha Yousaf", department: "Support", designation: "Support Officer" },
  { id: "E20", name: "Nimra Farooq", department: "HR", designation: "HR Officer" },
  { id: "E21", name: "Adeel Butt", department: "Sales", designation: "Sales Officer" },
  { id: "E22", name: "Sadia Zafar", department: "Operations", designation: "Project Officer" },
];

export function employeeName(id: string): string {
  return EMPLOYEES.find((e) => e.id === id)?.name ?? id;
}

/** A date today at hh:mm. */
function at(now: Date, h: number, m = 0): Date {
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  return d;
}
function hoursAgo(now: Date, h: number): Date {
  return new Date(now.getTime() - h * 3600_000);
}
function daysFrom(now: Date, days: number, h = 12): Date {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  d.setHours(h, 0, 0, 0);
  return d;
}

export function getAttendanceToday(now: Date): AttendanceRecord[] {
  const late = ["E05", "E12", "E18"];
  const absent = ["E15", "E21"];
  const leave = ["E16", "E20"];
  return EMPLOYEES.map((e, i) => {
    if (absent.includes(e.id)) return { employeeId: e.id, status: "absent" };
    if (leave.includes(e.id)) return { employeeId: e.id, status: "leave" };
    if (late.includes(e.id)) return { employeeId: e.id, status: "late", checkIn: at(now, 9, 25 + i) };
    if (e.id === CURRENT_EMPLOYEE_ID) return { employeeId: e.id, status: "present", checkIn: at(now, 8, 54) };
    return { employeeId: e.id, status: "present", checkIn: at(now, 8, 40 + (i % 18)) };
  });
}

export function getLeads(now: Date): Lead[] {
  const names = [
    "Shahzad Traders", "Al-Noor Textiles", "Rizwan Electronics", "Kiran Boutique", "Faraz Mobiles",
    "Green Valley Foods", "Ahsan Pharma", "City Shoes", "Nadia Cosmetics", "Prime Auto Parts",
    "Hassan Furniture", "Zara Jewellers", "Metro Bakers", "Sultan Garments", "Bright Kids Store",
    "Lahore Spices", "Fresh Mart", "Royal Carpets", "TechZone PK", "Saba Handicrafts",
    "Ittefaq Steel", "Mehran Tiles", "Gul Ahmed Outlet", "Asif Book Depot", "Karachi Kitchenware",
  ];
  const sources: LeadSource[] = ["Social Media", "Website", "Manual", "Social Media", "Other", "Website", "Social Media", "Manual"];
  const statuses: Lead["status"][] = ["new", "contacted", "follow_up", "converted", "follow_up", "lost", "contacted", "converted", "new", "follow_up"];
  const agents = ["E03", "E05", "E07", "E11", "E15", "E21"];
  // 25 named leads repeated into ~ a month of volume
  const out: Lead[] = [];
  for (let i = 0; i < 148; i++) {
    out.push({
      id: `L${1000 + i}`,
      clientName: names[i % names.length],
      phone: `0300-${String(1000000 + i * 7919).slice(-7)}`,
      source: sources[i % sources.length],
      agentId: agents[i % agents.length],
      status: statuses[i % statuses.length],
      createdAt: hoursAgo(now, (i * 5) % (24 * 30)),
    });
  }
  return out;
}

export function getFollowUpsToday(now: Date): FollowUp[] {
  return [
    { id: "F1", leadId: "L1002", clientName: "Rizwan Electronics", attempt: 2, channel: "Call", dueAt: at(now, 10, 30), agentId: "E07", done: true },
    { id: "F2", leadId: "L1008", clientName: "Nadia Cosmetics", attempt: 1, channel: "Chat", dueAt: at(now, 11, 15), agentId: "E07", done: false },
    { id: "F3", leadId: "L1014", clientName: "Bright Kids Store", attempt: 3, channel: "Call", dueAt: at(now, 12, 0), agentId: "E03", done: false },
    { id: "F4", leadId: "L1020", clientName: "Ittefaq Steel", attempt: 2, channel: "Call", dueAt: at(now, 14, 30), agentId: "E07", done: false },
    { id: "F5", leadId: "L1004", clientName: "Faraz Mobiles", attempt: 4, channel: "Chat", dueAt: at(now, 15, 0), agentId: "E11", done: false },
    { id: "F6", leadId: "L1011", clientName: "Zara Jewellers", attempt: 1, channel: "Call", dueAt: at(now, 16, 0), agentId: "E05", done: false },
    { id: "F7", leadId: "L1023", clientName: "Asif Book Depot", attempt: 2, channel: "Chat", dueAt: at(now, 16, 45), agentId: "E07", done: false },
  ];
}

export function getOpenTickets(now: Date): Ticket[] {
  return [
    { id: "T-2041", customerName: "Shahzad Traders", whatsapp: "0321-4455667", type: "Complain", priority: "very_high", subject: "Store checkout not working", createdAt: hoursAgo(now, 3), assigneeId: "E04", status: "in_progress" },
    { id: "T-2043", customerName: "Kiran Boutique", whatsapp: "0333-1122334", type: "Complain", priority: "very_high", subject: "Orders not syncing to dashboard", createdAt: hoursAgo(now, 0.75), assigneeId: "E07", status: "open" },
    { id: "T-2036", customerName: "Metro Bakers", whatsapp: "0300-9988776", type: "Request", priority: "high", subject: "Add new product category", createdAt: hoursAgo(now, 60), assigneeId: "E08", status: "open" },
    { id: "T-2039", customerName: "Prime Auto Parts", whatsapp: "0345-6677889", type: "Query", priority: "high", subject: "Invoice amount clarification", createdAt: hoursAgo(now, 20), assigneeId: "E07", status: "in_progress" },
    { id: "T-2030", customerName: "Lahore Spices", whatsapp: "0312-3344556", type: "Complain", priority: "medium", subject: "Delayed listing approval", createdAt: hoursAgo(now, 130), assigneeId: "E12", status: "open" },
    { id: "T-2040", customerName: "Royal Carpets", whatsapp: "0301-7788990", type: "Query", priority: "medium", subject: "Package upgrade options", createdAt: hoursAgo(now, 26), assigneeId: "E19", status: "open" },
    { id: "T-2042", customerName: "Fresh Mart", whatsapp: "0322-5566778", type: "Request", priority: "low", subject: "Change business address", createdAt: hoursAgo(now, 8), assigneeId: "E08", status: "open" },
    { id: "T-2025", customerName: "Mehran Tiles", whatsapp: "0346-1212343", type: "Query", priority: "low", subject: "Monthly report format", createdAt: hoursAgo(now, 200), assigneeId: "E16", status: "open" },
  ];
}

export function getVisitorsToday(now: Date): Visitor[] {
  return [
    { id: "V1", name: "Tariq Mehmood", purpose: "Client meeting – new store setup", meetToId: "E03", timeIn: at(now, 9, 40), timeOut: at(now, 10, 35) },
    { id: "V2", name: "Asma Kanwal", purpose: "Job interview – Support Officer", meetToId: "E02", timeIn: at(now, 10, 15), timeOut: at(now, 11, 0) },
    { id: "V3", name: "Naveed Akhtar", purpose: "Payment collection", meetToId: "E06", timeIn: at(now, 11, 20) },
    { id: "V4", name: "Rashid Mirza", purpose: "Product demo", meetToId: "E07", timeIn: at(now, 12, 5) },
    { id: "V5", name: "Courier – TCS", purpose: "Document delivery", meetToId: "E10", timeIn: at(now, 12, 30), timeOut: at(now, 12, 38) },
  ];
}

export function getApprovals(now: Date): ApprovalRequest[] {
  return [
    { id: "A1", kind: "Leave", requesterId: "E12", detail: "Casual leave, 2 days (Mon–Tue)", submittedAt: hoursAgo(now, 5), stage: "pending_l1" },
    { id: "A2", kind: "Attendance Correction", requesterId: "E09", detail: "Missing check-out yesterday (5:40 PM)", submittedAt: hoursAgo(now, 3), stage: "pending_l1" },
    { id: "A3", kind: "Short Leave", requesterId: "E19", detail: "2 hours, 3:30–5:30 PM today", submittedAt: hoursAgo(now, 2), stage: "pending_l1" },
    { id: "A4", kind: "Expense", requesterId: "E17", detail: "Printer toner × 3", amount: 18500, submittedAt: hoursAgo(now, 7), stage: "pending_l1" },
    { id: "A5", kind: "Advance Salary", requesterId: "E11", detail: "Advance against next salary", amount: 40000, submittedAt: hoursAgo(now, 26), stage: "pending_l2" },
    { id: "A6", kind: "High Discount", requesterId: "E03", detail: "25% on annual package – Ittefaq Steel", amount: 45000, submittedAt: hoursAgo(now, 9), stage: "pending_l2" },
    { id: "A7", kind: "Expense", requesterId: "E02", detail: "Office AC servicing (4 units)", amount: 62000, submittedAt: hoursAgo(now, 30), stage: "pending_l2" },
    { id: "A8", kind: "HR Letter", requesterId: "E02", detail: "Promotion letter – Ayesha Raza", submittedAt: hoursAgo(now, 20), stage: "pending_l2" },
    { id: "A9", kind: "Project Closure", requesterId: "E09", detail: "Al-Noor Textiles store launch", submittedAt: hoursAgo(now, 4), stage: "pending_l2" },
    { id: "A10", kind: "Leave", requesterId: "E07", detail: "Casual leave, 1 day (next Friday)", submittedAt: hoursAgo(now, 6), stage: "pending_l1" },
    { id: "A11", kind: "Expense", requesterId: "E07", detail: "Client visit fuel", amount: 2400, submittedAt: hoursAgo(now, 50), stage: "approved" },
  ];
}

export function getTasks(now: Date): Task[] {
  return [
    { id: "K1", title: "Close 5 new onboarding deals this week", assigneeId: "E07", dueAt: daysFrom(now, 3, 17), status: "in_progress" },
    { id: "K2", title: "Send quotation to Nadia Cosmetics", assigneeId: "E07", dueAt: at(now, 13, 0), status: "pending" },
    { id: "K3", title: "Update CRM notes for last week's calls", assigneeId: "E07", dueAt: daysFrom(now, -1, 17), status: "pending" },
    { id: "K4", title: "Prepare monthly sales report", assigneeId: "E07", dueAt: daysFrom(now, 5, 17), status: "pending" },
    { id: "K5", title: "Shoot product photos – Zara Jewellers", assigneeId: "E13", dueAt: daysFrom(now, -2, 17), status: "in_progress" },
    { id: "K6", title: "Reconcile November receipts", assigneeId: "E06", dueAt: daysFrom(now, -1, 17), status: "pending" },
    { id: "K7", title: "Inventory audit – laptops", assigneeId: "E17", dueAt: daysFrom(now, -3, 17), status: "pending" },
    { id: "K8", title: "Onboard 2 interns", assigneeId: "E20", dueAt: daysFrom(now, 2, 17), status: "completed" },
  ];
}

export function getProjects(now: Date): Project[] {
  return [
    { id: "P1", name: "Store launch", client: "Al-Noor Textiles", service: "Daraz store setup", officerId: "E09", deadline: daysFrom(now, -1), progress: 100, status: "completed" },
    { id: "P2", name: "Shopify migration", client: "Ittefaq Steel", service: "Website + catalogue", officerId: "E13", deadline: daysFrom(now, 12), progress: 55, status: "on_track" },
    { id: "P3", name: "Product listings (220 SKUs)", client: "Zara Jewellers", service: "Catalogue management", officerId: "E22", deadline: daysFrom(now, 4), progress: 38, status: "at_risk" },
    { id: "P4", name: "Ads campaign – winter sale", client: "Sultan Garments", service: "Social media ads", officerId: "E09", deadline: daysFrom(now, -3), progress: 80, status: "delayed" },
    { id: "P5", name: "Account management", client: "Metro Bakers", service: "Monthly retainer", officerId: "E07", deadline: daysFrom(now, 20), progress: 30, status: "on_track" },
    { id: "P6", name: "Amazon seller setup", client: "Saba Handicrafts", service: "Marketplace onboarding", officerId: "E22", deadline: daysFrom(now, 9), progress: 65, status: "on_track" },
    { id: "P7", name: "Brand store design", client: "Nadia Cosmetics", service: "Store design", officerId: "E07", deadline: daysFrom(now, 6), progress: 20, status: "at_risk" },
  ];
}

export function getFinance(now: Date): FinanceSummary {
  const months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(d.toLocaleDateString("en-PK", { month: "short" }));
  }
  const invoiced = [3.62, 3.95, 4.1, 3.88, 4.42, 4.85].map((x) => x * 1_000_000);
  const received = [3.4, 3.71, 3.86, 3.52, 4.05, 3.62].map((x) => x * 1_000_000);
  return {
    month: now.toLocaleDateString("en-PK", { month: "long", year: "numeric" }),
    invoiced: invoiced[5],
    received: received[5],
    pendingDues: 1_380_000,
    expenses: 612_000,
    expenseLimit: 800_000,
    trend: months.map((m, i) => ({ month: m, invoiced: invoiced[i], received: received[i] })),
  };
}

export function getNotices(now: Date): Notice[] {
  return [
    { id: "N1", kind: "assignment", text: "New complaint T-2043 (Very High) assigned to you", at: hoursAgo(now, 0.75) },
    { id: "N2", kind: "approval", text: "Your expense claim (Rs 2,400 – client visit fuel) was approved", at: hoursAgo(now, 20) },
    { id: "N3", kind: "announcement", text: "Office closed on 25 December (Quaid-e-Azam Day)", at: hoursAgo(now, 28) },
    { id: "N4", kind: "announcement", text: "Salary slips for last month are available", at: hoursAgo(now, 72) },
  ];
}
