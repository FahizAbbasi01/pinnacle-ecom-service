/**
 * SAMPLE CRM DATA used until the database is connected.
 * Built relative to "now" so today's follow-ups, SLA timers and visitors always look current.
 */
import type { Client, Lead, FollowUpLog, Ticket, Visitor, CallLog, ChatLog, ChatChannel, LeadStatus } from "./crm-types";
import type { LeadSource } from "./types";
import { dt, ymd } from "./dates";

const pad = (n: number, w: number) => String(n).padStart(w, "0");

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const at = (now: Date, daysAgo: number, h: number, m = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);
  return dt(d);
};
const hoursAgo = (now: Date, h: number) => dt(new Date(now.getTime() - h * 3600_000));

const PEOPLE = [
  "Shahzad Akram", "Noman Ali", "Rizwan Haider", "Kiran Shah", "Faraz Ahmed", "Waqas Butt", "Ahsan Javed", "Bilal Siddiqui",
  "Nadia Khan", "Asad Mirza", "Hassan Ali", "Zara Malik", "Kamran Akmal", "Sultan Mehmood", "Sana Tariq", "Junaid Iqbal",
  "Farhan Saeed", "Rehan Qureshi", "Arif Hussain", "Saba Noor", "Imtiaz Ahmed", "Mehran Khan", "Gul Zaman", "Asif Raza",
  "Tahir Abbas", "Usman Ghani", "Hamid Latif", "Sobia Aslam", "Naveed Anjum", "Fahad Mustafa",
];
const BUSINESSES = [
  "Shahzad Traders", "Al-Noor Textiles", "Rizwan Electronics", "Kiran Boutique", "Faraz Mobiles", "Green Valley Foods",
  "Ahsan Pharma", "City Shoes", "Nadia Cosmetics", "Prime Auto Parts", "Hassan Furniture", "Zara Jewellers", "Metro Bakers",
  "Sultan Garments", "Bright Kids Store", "Lahore Spices", "Fresh Mart", "Royal Carpets", "TechZone PK", "Saba Handicrafts",
  "Ittefaq Steel", "Mehran Tiles", "Gul Fabrics", "Asif Book Depot", "Karachi Kitchenware", "Usman Sports", "Hamid Crockery",
  "Sobia Bridal", "Naveed Perfumes", "Fahad Gadgets",
];
const CITIES = ["Lahore", "Lahore", "Lahore", "Faisalabad", "Gujranwala", "Sialkot", "Karachi", "Islamabad", "Multan"];
const NOTES = [
  "Wants a new store with about 40 products. Asked for a price list on WhatsApp.",
  "",
  "Already sells on Instagram; wants a proper website with cash on delivery.",
  "Asked about monthly management. Call after 4 PM.",
  "",
  "Budget around Rs 50,000. Wants to start before Eid.",
];
const SERVICES = ["Daraz store setup", "Shopify website", "Amazon seller onboarding", "Social media ads", "Product listings", "Account management", "Brand store design"];
const SALES = ["E03", "E05", "E07", "E11", "E15", "E21"];
const SUPPORT = ["E04", "E08", "E12", "E16", "E19"];

const phone = (r: () => number) => `03${pad(Math.floor(r() * 50), 2)}-${pad(Math.floor(r() * 9999999), 7)}`;

/** Clients = businesses that already work with Pinnacle (first 18). */
export function seedClients(now: Date): Client[] {
  const r = rng(42);
  return BUSINESSES.slice(0, 18).map((b, i) => ({
    id: `C${pad(101 + i, 3)}`,
    name: PEOPLE[i],
    phone: phone(r),
    whatsapp: phone(r),
    cnic: `35${pad(100 + Math.floor(r() * 899), 3)}-${pad(Math.floor(r() * 9999999), 7)}-${1 + Math.floor(r() * 9)}`,
    city: CITIES[i % CITIES.length],
    address: `House ${10 + Math.floor(r() * 400)}, ${["Johar Town", "Gulberg", "Model Town", "DHA", "Bahria Town", "Samanabad"][i % 6]}`,
    businessName: b,
    businessPhone: `042-${pad(35000000 + Math.floor(r() * 999999), 8)}`,
    businessAddress: `Shop ${1 + Math.floor(r() * 90)}, ${["Hall Road", "Liberty Market", "Anarkali", "Mall Road", "Shah Alam Market", "Ichhra"][i % 6]}, ${CITIES[i % CITIES.length]}`,
    createdAt: at(now, 30 + i * 9, 11),
    archived: false,
  }));
}

/** Today's scheduled follow-ups, matching the dashboards (agent, time, channel). */
const TODAY_FU: [string, string, number, number][] = [
  // business, agent, hour, minute
  ["Nadia Cosmetics", "E07", 11, 15],
  ["Bright Kids Store", "E03", 12, 0],
  ["Ittefaq Steel", "E07", 14, 30],
  ["Faraz Mobiles", "E11", 15, 0],
  ["Zara Jewellers", "E05", 16, 0],
  ["Asif Book Depot", "E07", 16, 45],
];

export function seedLeads(now: Date, clients: Client[]): { leads: Lead[]; followUps: FollowUpLog[] } {
  const r = rng(7);
  const leads: Lead[] = [];
  const followUps: FollowUpLog[] = [];
  const sources: LeadSource[] = ["Social Media", "Website", "Manual", "Social Media", "Other", "Website", "Social Media", "Manual"];
  const statuses: LeadStatus[] = ["follow_up", "contacted", "new", "converted", "follow_up", "lost", "contacted", "converted", "new", "follow_up"];
  const responses = [
    "Interested, asked for package details on WhatsApp",
    "Busy, asked to call back later",
    "Wants pricing for 3 months",
    "Comparing with another agency",
    "Asked for portfolio / previous stores",
    "Ready to start, needs quotation",
    "Did not pick up",
    "Will discuss with partner and confirm",
  ];
  const sourceNotes: Record<LeadSource, string[]> = {
    "Social Media": ["Facebook ad", "Instagram DM", "TikTok comment"],
    Website: ["Contact form", "Live chat"],
    Manual: ["Walk-in", "Referral from existing client", "Exhibition"],
    Other: ["Google Maps listing", "Cold call list"],
  };

  for (let i = 0; i < BUSINESSES.length; i++) {
    const b = BUSINESSES[(i + 4) % BUSINESSES.length];
    const todayFu = TODAY_FU.find((t) => t[0] === b);
    let status = statuses[i % statuses.length];
    const agentId = todayFu ? todayFu[1] : SALES[i % SALES.length];
    if (todayFu && (status === "converted" || status === "lost")) status = "follow_up";
    const createdDaysAgo = Math.floor(r() * 28) + (todayFu ? 3 : 0);
    const id = `L${1001 + i}`;
    const src = sources[i % sources.length];
    const client = clients.find((c) => c.businessName === b);
    const lead: Lead = {
      id,
      clientName: client?.name ?? PEOPLE[(i + 4) % PEOPLE.length],
      phone: client?.phone ?? phone(r),
      businessName: b,
      city: CITIES[i % CITIES.length],
      source: src,
      sourceNote: sourceNotes[src][i % sourceNotes[src].length],
      interest: SERVICES[i % SERVICES.length],
      interestNote: NOTES[i % NOTES.length] || undefined,
      agentId,
      status,
      createdAt: at(now, createdDaysAgo, 10 + (i % 7), (i * 7) % 60),
      clientId: status === "converted" ? client?.id : undefined,
    };
    // contact history
    const n = status === "new" ? 0 : status === "contacted" ? 1 : status === "follow_up" ? 2 + (i % 3) : 2 + (i % 2);
    for (let k = 0; k < n; k++) {
      const days = Math.max(1, createdDaysAgo - 1 - k * 3); // never in the future
      followUps.push({
        id: `F${id}-${k + 1}`,
        leadId: id,
        at: at(now, days, 10 + ((i + k) % 7), (k * 13) % 60),
        channel: (i + k) % 3 === 0 ? "Chat" : "Call",
        response: responses[(i + k) % responses.length],
        agentId,
      });
    }
    if (todayFu) lead.nextFollowUpAt = at(now, 0, todayFu[2], todayFu[3]);
    else if (status === "new" || status === "contacted" || status === "follow_up") {
      const d = new Date(now);
      d.setDate(d.getDate() + ((i % 5) - 2)); // some overdue, some upcoming
      d.setHours(11 + (i % 6), 0, 0, 0);
      lead.nextFollowUpAt = dt(d);
    }
    leads.push(lead);
  }
  // A follow-up already done this morning (Rizwan Electronics)
  const rz = leads.find((l) => l.businessName === "Rizwan Electronics");
  if (rz) {
    rz.agentId = "E07";
    rz.status = "follow_up";
    followUps.push({ id: `F${rz.id}-today`, leadId: rz.id, at: at(now, 0, 10, 30), channel: "Call", response: "Agreed to a demo next week", agentId: "E07" });
    const next = new Date(now); next.setDate(next.getDate() + 5); next.setHours(12, 0, 0, 0);
    rz.nextFollowUpAt = dt(next);
  }
  return { leads, followUps };
}

export function seedTickets(now: Date, clients: Client[]): Ticket[] {
  const c = (b: string) => clients.find((x) => x.businessName === b);
  const mk = (
    id: string, b: string, type: Ticket["type"], priority: Ticket["priority"], subject: string, description: string,
    created: string, assigneeId: string, status: Ticket["status"], notes: Ticket["notes"] = [], resolvedAt?: string, createdById?: string,
  ): Ticket => {
    const cl = c(b);
    return {
      id, customerName: cl?.name ? `${cl.name} (${b})` : b, whatsapp: cl?.whatsapp ?? "0300-0000000", phone: cl?.phone ?? "0300-0000000",
      clientId: cl?.id, type, priority, subject, description, createdAt: created, assigneeId, createdById: createdById ?? assigneeId, status, notes, resolvedAt,
    };
  };
  return [
    mk("T-2041", "Shahzad Traders", "Complain", "very_high", "Store checkout not working", "Customers get an error at payment step since this morning.", hoursAgo(now, 3), "E04", "in_progress",
      [{ at: hoursAgo(now, 2.5), byId: "E04", text: "Checked store settings, payment gateway key expired. Asked client for new key." }]),
    mk("T-2043", "Kiran Boutique", "Complain", "very_high", "Orders not syncing to dashboard", "Last 2 days orders are not showing in the seller dashboard.", hoursAgo(now, 0.75), "E07", "open", [], undefined, "E04"),
    mk("T-2036", "Metro Bakers", "Request", "high", "Add new product category", "Wants a new 'Cakes' category with 12 products.", hoursAgo(now, 60), "E08", "open", [], undefined, "E10"),
    mk("T-2039", "Prime Auto Parts", "Query", "high", "Invoice amount clarification", "Asked why November invoice is higher than October.", hoursAgo(now, 20), "E07", "in_progress",
      [{ at: hoursAgo(now, 18), byId: "E07", text: "Extra charge is for 40 extra listings. Sent breakdown on WhatsApp, waiting for reply." }]),
    mk("T-2030", "Lahore Spices", "Complain", "medium", "Delayed listing approval", "15 products stuck in review on Daraz for a week.", hoursAgo(now, 130), "E12", "open"),
    mk("T-2040", "Royal Carpets", "Query", "medium", "Package upgrade options", "Wants to know difference between Silver and Gold packages.", hoursAgo(now, 26), "E19", "open", [], undefined, "E10"),
    mk("T-2042", "Fresh Mart", "Request", "low", "Change business address", "New shop address to be updated on all marketplaces.", hoursAgo(now, 8), "E08", "open"),
    mk("T-2025", "Mehran Tiles", "Query", "low", "Monthly report format", "Wants the monthly report in Excel instead of PDF.", hoursAgo(now, 200), "E16", "open"),
    mk("T-2031", "Zara Jewellers", "Complain", "high", "Wrong product photos uploaded", "Two necklaces have swapped photos.", hoursAgo(now, 100), "E08", "resolved",
      [{ at: hoursAgo(now, 80), byId: "E08", text: "Photos corrected and re-uploaded. Client confirmed." }], hoursAgo(now, 80)),
    mk("T-2028", "Al-Noor Textiles", "Request", "medium", "Add 2 staff logins", "Needs seller-centre access for two new staff.", hoursAgo(now, 170), "E04", "closed",
      [{ at: hoursAgo(now, 150), byId: "E04", text: "Sub-accounts created and shared." }], hoursAgo(now, 150)),
  ];
}

export function seedVisitors(now: Date): Visitor[] {
  const r = rng(99);
  const v = (id: string, name: string, purpose: string, meet: string, daysAgo: number, inH: number, inM: number, out?: [number, number]): Visitor => ({
    id, name, phone: phone(r), cnic: `35${pad(100 + Math.floor(r() * 899), 3)}-${pad(Math.floor(r() * 9999999), 7)}-${1 + Math.floor(r() * 9)}`,
    purpose, meetToId: meet, timeIn: at(now, daysAgo, inH, inM), timeOut: out ? at(now, daysAgo, out[0], out[1]) : undefined, loggedById: "E10",
  });
  const today = [
    v("V-311", "Tariq Mehmood", "Client meeting – new store setup", "E03", 0, 9, 40, [10, 35]),
    v("V-312", "Asma Kanwal", "Job interview – Support Officer", "E02", 0, 10, 15, [11, 0]),
    v("V-313", "Naveed Akhtar", "Payment collection", "E06", 0, 11, 20),
    v("V-314", "Rashid Mirza", "Product demo", "E07", 0, 12, 5),
    v("V-315", "Courier – TCS", "Document delivery", "E10", 0, 12, 30, [12, 38]),
  ].filter((x) => x.timeIn <= dt(now));
  return [
    ...today,
    v("V-306", "Shahid Nawaz", "Quotation discussion", "E05", 1, 11, 0, [11, 45]),
    v("V-307", "Ayesha Siddiqa", "Job interview – Intern", "E02", 1, 14, 0, [14, 40]),
    v("V-308", "Imran Butt", "Laptop repair vendor", "E17", 1, 15, 10, [16, 0]),
    v("V-301", "Mrs. Rubina", "Complaint follow-up", "E04", 2, 12, 15, [12, 50]),
    v("V-302", "Kashif Jamil", "Partnership meeting", "E01", 2, 16, 0, [17, 10]),
  ];
}

export function seedCalls(now: Date, leads: Lead[]): CallLog[] {
  const r = rng(5);
  const purposes = ["Follow-up on quotation", "New inquiry", "Complaint about delay", "Payment reminder", "Package details", "Account setup help"];
  const out: CallLog[] = [];
  for (let i = 0; i < 26; i++) {
    const l = leads[i % leads.length];
    const agent = i % 4 === 0 ? SUPPORT[i % SUPPORT.length] : l.agentId;
    out.push({
      id: `CL-${5100 + i}`, clientName: `${l.clientName} (${l.businessName})`, phone: l.phone,
      at: at(now, Math.floor(i / 5), 9 + (i % 8), (i * 11) % 60), purpose: purposes[i % purposes.length],
      type: i % 3 === 0 ? "Incoming" : "Outgoing", extension: EXTENSIONS[agent] ?? "100",
      description: ["Discussed package, will send quotation", "Client asked to call tomorrow", "Explained the delay, promised update by evening", "Payment promised by Friday", "Shared WhatsApp details", "Walked through seller-centre settings"][i % 6],
      agentId: agent,
    });
    void r;
  }
  return out.filter((c) => c.at <= dt(now));
}

export function seedChats(now: Date, leads: Lead[]): ChatLog[] {
  const channels: ChatChannel[] = ["WhatsApp", "WhatsApp", "Web chat", "Email"];
  const out: ChatLog[] = [];
  for (let i = 0; i < 22; i++) {
    const l = leads[(i * 3) % leads.length];
    out.push({
      id: `CH-${7200 + i}`, clientName: `${l.clientName} (${l.businessName})`, phone: l.phone,
      at: at(now, Math.floor(i / 4), 9 + (i % 9), (i * 17) % 60), purpose: ["Price inquiry", "Send portfolio", "Order issue", "Invoice copy", "Meeting time"][i % 5],
      channel: channels[i % channels.length],
      description: ["Shared package PDF and prices", "Sent 5 store links from portfolio", "Forwarded to support team", "Emailed November invoice", "Fixed meeting for Monday 3 pm"][i % 5],
      agentId: i % 5 === 0 ? SUPPORT[i % SUPPORT.length] : l.agentId,
    });
  }
  return out.filter((c) => c.at <= dt(now));
}

/** Desk phone extensions per employee (Super Admin assigns these). */
export const EXTENSIONS: Record<string, string> = {
  E01: "101", E02: "102", E03: "111", E04: "121", E05: "112", E07: "113", E08: "122", E10: "100",
  E11: "114", E12: "123", E15: "115", E16: "124", E19: "125", E21: "116",
};

export function seedToday(now: Date) {
  return ymd(now);
}
