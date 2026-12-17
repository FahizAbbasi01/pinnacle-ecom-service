import { addDays, ymd } from "./dates";
import type { ExpenseItem, ExpenseSettings, InventoryIssue, InventoryItem, InventoryLog, ProjectItem, TaskItem } from "./ops-types";

export function seedTasks(now: Date): TaskItem[] {
  const today = ymd(now);
  const t = (d: number, hhmm = "17:00") => `${addDays(today, d)}T${hhmm}`;
  return [
    {
      id: "TSK-101", kind: "target", title: "Close 5 new onboarding deals this week",
      description: "Convert warm leads from Daraz & Shopify pipeline into signed invoices.",
      priority: "high", status: "in_progress", assigneeId: "E07", department: "Sales",
      createdById: "E03", createdAt: t(-3, "09:30"), dueAt: t(3, "17:00"),
      targetValue: 5, currentValue: 3, unit: "deals",
      updates: [{ at: t(-1, "16:10"), byId: "E07", text: "Closed 3 deals so far; 2 quotations sent.", currentValue: 3 }],
    },
    {
      id: "TSK-102", kind: "task", title: "Send quotation to Nadia Cosmetics",
      description: "Include Daraz store setup and 50 product listings with 10% voucher.",
      priority: "high", status: "pending", assigneeId: "E07", department: "Sales",
      createdById: "E03", createdAt: t(0, "09:15"), dueAt: t(0, "15:30"),
      updates: [],
    },
    {
      id: "TSK-103", kind: "task", title: "Update CRM notes for last week's calls",
      description: "Verify every incoming and outgoing call has client purpose and outcome.",
      priority: "medium", status: "pending", assigneeId: "E07", department: "Sales",
      createdById: "E02", createdAt: t(-4, "10:00"), dueAt: t(-1, "17:00"),
      updates: [],
    },
    {
      id: "TSK-104", kind: "task", title: "Prepare monthly sales report",
      description: "Summary of converted leads, active proposals, and pending recoveries.",
      priority: "medium", status: "pending", assigneeId: "E07", department: "Sales",
      createdById: "E03", createdAt: t(-1, "11:00"), dueAt: t(5, "17:00"),
      updates: [],
    },
    {
      id: "TSK-105", kind: "task", title: "Shoot product photos – Zara Jewellers",
      description: "Clean white-background studio shots for 40 catalogue SKUs.",
      priority: "high", status: "in_progress", assigneeId: "E13", department: "Operations",
      createdById: "E02", createdAt: t(-5, "10:30"), dueAt: t(-2, "17:00"),
      updates: [{ at: t(-2, "14:00"), byId: "E13", text: "30 items shot, remaining 10 waiting for client samples." }],
    },
    {
      id: "TSK-106", kind: "task", title: "Reconcile monthly bank receipts",
      description: "Match all bank transfer receipts against invoice payment ledger.",
      priority: "high", status: "pending", assigneeId: "E06", department: "Accounts",
      createdById: "E01", createdAt: t(-3, "12:00"), dueAt: t(-1, "17:00"),
      updates: [],
    },
    {
      id: "TSK-107", kind: "task", title: "Inventory audit – laptops & routers",
      description: "Verify serial tags for every laptop issued to Operations and Sales.",
      priority: "medium", status: "pending", assigneeId: "E17", department: "Operations",
      createdById: "E02", createdAt: t(-5, "09:45"), dueAt: t(-3, "17:00"),
      updates: [],
    },
    {
      id: "TSK-108", kind: "task", title: "Onboard 2 sales interns",
      description: "Collect CNIC, education documents and assign desk extensions.",
      priority: "low", status: "completed", assigneeId: "E20", department: "HR",
      createdById: "E02", createdAt: t(-6, "10:00"), dueAt: t(2, "17:00"),
      updates: [{ at: t(-1, "15:20"), byId: "E20", text: "Documents uploaded and orientations done.", status: "completed" }],
    },
    {
      id: "TSK-109", kind: "target", title: "Resolve 95% of support tickets within SLA",
      description: "Keep Very High tickets under 2 hours and clear High tickets same day.",
      priority: "high", status: "in_progress", assigneeId: "E04", department: "Support",
      createdById: "E01", createdAt: t(-10, "09:00"), dueAt: t(7, "17:30"),
      targetValue: 95, currentValue: 88, unit: "%",
      updates: [{ at: t(-1, "17:00"), byId: "E04", text: "Current SLA adherence at 88%.", currentValue: 88 }],
    },
  ];
}

export function seedProjects(now: Date): ProjectItem[] {
  const today = ymd(now);
  return [
    {
      id: "PRJ-101", name: "Store launch", client: "Al-Noor Textiles", service: "Daraz store setup",
      officerId: "E09", teamIds: ["E09", "E13"], startDate: addDays(today, -20), deadline: addDays(today, -1),
      progress: 100, status: "pending_closure", createdById: "E02", createdAt: `${addDays(today, -20)}T10:00`,
      description: "Full Daraz flagship store creation, banner graphics, and initial 25 textile SKU listings.",
      milestones: [
        { id: "M1", title: "Store registration & verification", dueDate: addDays(today, -15), done: true, approvedById: "E01", approvedAt: `${addDays(today, -14)}T12:00` },
        { id: "M2", title: "Brand storefront design", dueDate: addDays(today, -8), done: true, approvedById: "E01", approvedAt: `${addDays(today, -7)}T15:00` },
        { id: "M3", title: "25 product listings live", dueDate: addDays(today, -2), done: true },
      ],
      updates: [
        { at: `${addDays(today, -2)}T16:40`, byId: "E09", text: "All 25 listings live and tested. Handover guide shared with client.", progress: 100 },
      ],
      closureReq: { byId: "E09", at: `${addDays(today, -1)}T17:10`, note: "Store launch delivered and client confirmed sign-off on WhatsApp.", stage: "pending_sa" },
    },
    {
      id: "PRJ-102", name: "Shopify migration", client: "Ittefaq Steel", service: "Shopify website",
      officerId: "E13", teamIds: ["E13", "E09"], startDate: addDays(today, -12), deadline: addDays(today, 12),
      progress: 55, status: "on_track", createdById: "E01", createdAt: `${addDays(today, -12)}T11:00`,
      description: "B2B Shopify catalogue with bulk quote request form and courier rate integration.",
      milestones: [
        { id: "M1", title: "Theme & navigation setup", dueDate: addDays(today, -4), done: true, approvedById: "E01", approvedAt: `${addDays(today, -3)}T11:00` },
        { id: "M2", title: "50 catalogue products imported", dueDate: addDays(today, 4), done: false },
        { id: "M3", title: "Payment & courier integration", dueDate: addDays(today, 10), done: false },
      ],
      updates: [{ at: `${addDays(today, -1)}T15:00`, byId: "E13", text: "Theme approved; 28 of 50 SKUs uploaded.", progress: 55 }],
    },
    {
      id: "PRJ-103", name: "Product listings (220 SKUs)", client: "Zara Jewellers", service: "Product listing",
      officerId: "E22", teamIds: ["E22", "E13"], startDate: addDays(today, -10), deadline: addDays(today, 4),
      progress: 38, status: "at_risk", createdById: "E02", createdAt: `${addDays(today, -10)}T12:00`,
      description: "SEO titles, descriptions and edited photos for 220 jewellery items.",
      milestones: [
        { id: "M1", title: "First 100 SKUs", dueDate: addDays(today, -2), done: false },
        { id: "M2", title: "Remaining 120 SKUs", dueDate: addDays(today, 3), done: false },
      ],
      updates: [{ at: `${addDays(today, -1)}T14:20`, byId: "E22", text: "84 SKUs done; waiting on final batch of photos from studio.", progress: 38 }],
    },
    {
      id: "PRJ-104", name: "Ads campaign – winter sale", client: "Sultan Garments", service: "Social media ads management",
      officerId: "E09", teamIds: ["E09"], startDate: addDays(today, -18), deadline: addDays(today, -3),
      progress: 80, status: "delayed", createdById: "E02", createdAt: `${addDays(today, -18)}T09:30`,
      description: "Meta & TikTok winter clearance campaign + pixel conversion tracking.",
      milestones: [
        { id: "M1", title: "Pixel & catalog sync", dueDate: addDays(today, -12), done: true },
        { id: "M2", title: "Campaign creatives & launch", dueDate: addDays(today, -6), done: true },
        { id: "M3", title: "ROAS optimization report", dueDate: addDays(today, -3), done: false },
      ],
      updates: [{ at: `${addDays(today, -2)}T17:00`, byId: "E09", text: "Creatives live; preparing final ROAS report after ad account verification delay.", progress: 80 }],
    },
    {
      id: "PRJ-105", name: "Account management", client: "Metro Bakers", service: "Account management – Silver",
      officerId: "E07", teamIds: ["E07"], startDate: addDays(today, -7), deadline: addDays(today, 20),
      progress: 30, status: "on_track", createdById: "E03", createdAt: `${addDays(today, -7)}T10:30`,
      description: "Monthly store retainer covering 50 SKUs, pricing updates, and weekly performance check.",
      milestones: [
        { id: "M1", title: "Catalogue audit & keyword cleanup", dueDate: addDays(today, 2), done: false },
        { id: "M2", title: "Mid-month performance review", dueDate: addDays(today, 14), done: false },
      ],
      updates: [],
    },
    {
      id: "PRJ-106", name: "Amazon seller setup", client: "Saba Handicrafts", service: "Amazon seller onboarding",
      officerId: "E22", teamIds: ["E22", "E09"], startDate: addDays(today, -9), deadline: addDays(today, 9),
      progress: 65, status: "on_track", createdById: "E01", createdAt: `${addDays(today, -9)}T14:00`,
      description: "Seller Central account verification, brand registry prep, and 30 handicraft listings.",
      milestones: [
        { id: "M1", title: "Seller verification passed", dueDate: addDays(today, -3), done: true, approvedById: "E01", approvedAt: `${addDays(today, -2)}T16:00` },
        { id: "M2", title: "30 listings & A+ content", dueDate: addDays(today, 8), done: false },
      ],
      updates: [{ at: `${addDays(today, -1)}T11:30`, byId: "E22", text: "Account verified; 18 listings drafted.", progress: 65 }],
    },
    {
      id: "PRJ-107", name: "Brand store design", client: "Nadia Cosmetics", service: "Brand store design",
      officerId: "E07", teamIds: ["E07", "E13"], startDate: addDays(today, -4), deadline: addDays(today, 6),
      progress: 20, status: "at_risk", createdById: "E03", createdAt: `${addDays(today, -4)}T13:00`,
      description: "Custom brand storefront banners, category tiles, and mobile layout.",
      milestones: [
        { id: "M1", title: "Moodboard & color palette", dueDate: addDays(today, 1), done: false },
        { id: "M2", title: "Final banner delivery", dueDate: addDays(today, 5), done: false },
      ],
      updates: [],
    },
  ];
}

export function seedInventory(now: Date): { items: InventoryItem[]; issues: InventoryIssue[]; logs: InventoryLog[] } {
  const today = ymd(now);
  const items: InventoryItem[] = [
    { id: "ITM-01", name: "Dell Latitude 5420 Laptop", category: "Laptops & IT", sku: "IT-LAP-01", unit: "pcs", totalQty: 14, minStock: 3, unitCost: 135000, location: "IT Store Room", status: "approved", addedById: "E17", addedAt: `${addDays(today, -60)}T10:00`, approvedById: "E01", approvedAt: `${addDays(today, -60)}T14:00` },
    { id: "ITM-02", name: "24-inch IPS Office Monitor", category: "Laptops & IT", sku: "IT-MON-02", unit: "pcs", totalQty: 10, minStock: 2, unitCost: 34000, location: "IT Store Room", status: "approved", addedById: "E17", addedAt: `${addDays(today, -45)}T11:00`, approvedById: "E01", approvedAt: `${addDays(today, -45)}T15:00` },
    { id: "ITM-03", name: "Grandstream Desk IP Phone", category: "Networking", sku: "NET-PHN-03", unit: "pcs", totalQty: 12, minStock: 2, unitCost: 14500, location: "Reception / Sales Hall", status: "approved", addedById: "E17", addedAt: `${addDays(today, -40)}T09:30`, approvedById: "E01", approvedAt: `${addDays(today, -40)}T11:00` },
    { id: "ITM-04", name: "Ergonomic Mesh Office Chair", category: "Furniture", sku: "FUR-CHR-04", unit: "pcs", totalQty: 22, minStock: 3, unitCost: 26000, location: "Main Floor", status: "approved", addedById: "E02", addedAt: `${addDays(today, -50)}T10:00`, approvedById: "E01", approvedAt: `${addDays(today, -50)}T12:00` },
    { id: "ITM-05", name: "HP LaserJet Toner Cartridge", category: "Supplies & Stationery", sku: "SUP-TON-05", unit: "boxes", totalQty: 5, minStock: 3, unitCost: 6200, location: "Admin Cabinet", status: "approved", addedById: "E17", addedAt: `${addDays(today, -15)}T12:00`, approvedById: "E01", approvedAt: `${addDays(today, -15)}T16:00` },
    { id: "ITM-06", name: "Studio Ring Light & Tripod Kit", category: "Office Equipment", sku: "EQP-LGT-06", unit: "sets", totalQty: 3, minStock: 1, unitCost: 18500, location: "Studio Corner", status: "pending_sa", addedById: "E17", addedAt: `${addDays(today, -1)}T14:20`, note: "New studio stock purchased for Zara Jewellers photography" },
  ];

  const issues: InventoryIssue[] = [
    { id: "ISS-1", itemId: "ITM-01", employeeId: "E07", qty: 1, serialTag: "DL-5420-007", condition: "Good", issuedAt: `${addDays(today, -35)}T10:00`, issuedById: "E17", note: "Primary work laptop" },
    { id: "ISS-2", itemId: "ITM-01", employeeId: "E09", qty: 1, serialTag: "DL-5420-009", condition: "New", issuedAt: `${addDays(today, -28)}T11:00`, issuedById: "E17", note: "Operations project workstation" },
    { id: "ISS-3", itemId: "ITM-01", employeeId: "E13", qty: 1, serialTag: "DL-5420-013", condition: "Good", issuedAt: `${addDays(today, -22)}T10:30`, issuedById: "E17" },
    { id: "ISS-4", itemId: "ITM-03", employeeId: "E07", qty: 1, serialTag: "EXT-103", condition: "Good", issuedAt: `${addDays(today, -35)}T10:05`, issuedById: "E17", note: "Desk extension 103" },
    { id: "ISS-5", itemId: "ITM-03", employeeId: "E10", qty: 1, serialTag: "EXT-100", condition: "New", issuedAt: `${addDays(today, -30)}T09:30`, issuedById: "E17", note: "Reception desk phone" },
    { id: "ISS-6", itemId: "ITM-02", employeeId: "E13", qty: 1, serialTag: "MON-024-04", condition: "Good", issuedAt: `${addDays(today, -20)}T12:00`, issuedById: "E17" },
    { id: "ISS-7", itemId: "ITM-05", employeeId: "E10", qty: 2, serialTag: "BATCH-NOV", condition: "New", issuedAt: `${addDays(today, -12)}T15:00`, issuedById: "E17", note: "Front desk printer refill" },
  ];

  const logs: InventoryLog[] = [
    { id: "IL-1", at: `${addDays(today, -1)}T14:20`, byId: "E17", itemId: "ITM-06", kind: "stock_in", qty: 3, text: "Added 3 sets of Studio Ring Light & Tripod Kit (pending approval)" },
    { id: "IL-2", at: `${addDays(today, -12)}T15:00`, byId: "E17", itemId: "ITM-05", kind: "issue", qty: 2, text: "Issued 2 boxes HP LaserJet Toner Cartridge to Maryam Javed" },
    { id: "IL-3", at: `${addDays(today, -20)}T12:00`, byId: "E17", itemId: "ITM-02", kind: "issue", qty: 1, text: "Issued 1 × 24-inch IPS Office Monitor to Faisal Mehmood" },
  ];

  return { items, issues, logs };
}

export function seedExpenses(now: Date): { expenses: ExpenseItem[]; settings: ExpenseSettings } {
  const today = ymd(now);
  const settings: ExpenseSettings = {
    monthlyLimit: 800000,
    saThreshold: 25000,
    categoryLimits: {
      "Marketing & Ads": 250000,
      "Rent & Bills": 220000,
      "Utilities": 85000,
    },
  };

  const expenses: ExpenseItem[] = [
    {
      id: "EXP-101", date: addDays(today, -6), title: "Office rent – main floor", category: "Rent & Bills",
      kind: "office", amount: 185000, vendor: "Gulberg Commercial Plaza", notes: "Monthly office lease",
      submittedById: "E02", createdAt: `${addDays(today, -6)}T10:30`,
      path: ["pending_sa"], stage: "approved",
      trail: [{ step: "pending_sa", byId: "E01", at: `${addDays(today, -6)}T12:00`, decision: "approved" }],
      paid: true, paidAt: `${addDays(today, -6)}T14:00`, paidById: "E06",
    },
    {
      id: "EXP-102", date: addDays(today, -4), title: "LESCO electricity bill", category: "Utilities",
      kind: "office", amount: 46500, vendor: "LESCO", notes: "Commercial meter #44920",
      submittedById: "E02", createdAt: `${addDays(today, -4)}T11:00`,
      path: ["pending_sa"], stage: "approved",
      trail: [{ step: "pending_sa", byId: "E01", at: `${addDays(today, -4)}T15:10`, decision: "approved" }],
      paid: true, paidAt: `${addDays(today, -4)}T16:30`, paidById: "E06",
    },
    {
      id: "EXP-103", date: addDays(today, -3), title: "Client visit fuel reimbursement", category: "Travel & Fuel",
      kind: "claim", amount: 2400, vendor: "PSO Station", notes: "Visited Ittefaq Steel & Metro Bakers",
      submittedById: "E07", createdAt: `${addDays(today, -3)}T17:00`,
      path: ["pending_admin"], stage: "approved",
      trail: [{ step: "pending_admin", byId: "E02", at: `${addDays(today, -2)}T10:15`, decision: "approved" }],
      paid: true, paidAt: `${addDays(today, -2)}T14:00`, paidById: "E06",
    },
    {
      id: "EXP-104", date: addDays(today, -1), title: "Printer toner × 3", category: "Office Supplies",
      kind: "claim", amount: 18500, vendor: "Hall Road Printers", notes: "LaserJet toner boxes for Accounts & Reception",
      submittedById: "E17", createdAt: `${addDays(today, -1)}T11:20`,
      path: ["pending_admin"], stage: "pending_admin", trail: [], paid: false,
    },
    {
      id: "EXP-105", date: addDays(today, -1), title: "Office AC servicing (4 units)", category: "Equipment & Maintenance",
      kind: "office", amount: 62000, vendor: "CoolCare Services", notes: "Compressor gas refill and coil cleaning",
      submittedById: "E02", createdAt: `${addDays(today, -1)}T15:30`,
      path: ["pending_sa"], stage: "pending_sa", trail: [], paid: false,
    },
    {
      id: "EXP-106", date: today, title: "Meta lead-gen ad top-up", category: "Marketing & Ads",
      kind: "office", amount: 95000, vendor: "Meta Platforms", notes: "December e-commerce package campaign",
      submittedById: "E03", createdAt: `${today}T10:10`,
      path: ["pending_admin", "pending_sa"], stage: "pending_admin", trail: [], paid: false,
    },
  ];

  return { expenses, settings };
}
