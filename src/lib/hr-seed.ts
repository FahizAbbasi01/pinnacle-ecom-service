/**
 * SAMPLE HR DATA used until the database is connected.
 * Generated relative to today so the screens always look current.
 */
import { EMPLOYEES } from "./data";
import type {
  EmployeeProfile, Punch, LeaveRequest, CorrectionRequest, Holiday, ProfileChangeRequest, EmployeeDocument,
} from "./hr-types";
import { addDays, dateRange, minutesOf, ymd } from "./dates";

const FATHERS = ["Muhammad Qureshi", "Abdul Malik", "Tariq Mehmood", "Raza Ali", "Javed Sheikh", "Noor Ahmed",
  "Mushtaq Ahmed", "Iqbal Hussain", "Hassan Raza", "Javed Iqbal", "Akram Khan", "Muhammad Aslam", "Mehmood Akhtar",
  "Saeed Anwar", "Liaquat Ali", "Ghulam Abbas", "Abdul Rehman", "Shahid Mehmood", "Yousaf Butt", "Umar Farooq",
  "Bashir Butt", "Zafar Iqbal"];
const CITIES = ["Lahore", "Lahore", "Lahore", "Lahore", "Kasur", "Sheikhupura", "Gujranwala"];
const EDU = ["BBA", "MBA", "BS Computer Science", "B.Com", "M.Com", "BS Software Engineering", "Intermediate (FA)", "BS English"];
const BANKS = ["Meezan Bank", "HBL", "UBL", "Bank Alfalah", "MCB Bank", "Allied Bank"];
const BANK_CODES: Record<string, string> = { "Meezan Bank": "MEZN", HBL: "HABB", UBL: "UNIL", "Bank Alfalah": "ALFH", "MCB Bank": "MUCB", "Allied Bank": "ABPA" };
const SALARY: Record<string, number> = {
  CEO: 450000, "Admin Manager": 180000, "Sales Lead": 150000, "Support Lead": 140000, "Sales Officer": 75000,
  Accountant: 95000, "Support Officer": 65000, "Project Officer": 85000, "Front Desk": 50000, "Billing Officer": 70000,
  "Store Keeper": 45000, Intern: 25000, "HR Officer": 70000,
};

/** Sales staff report to Usman (Sales Lead), support staff to Ayesha (Support Lead). */
const SUPERVISOR: Record<string, string> = {
  E05: "E03", E07: "E03", E11: "E03", E15: "E03", E18: "E03", E21: "E03",
  E08: "E04", E12: "E04", E16: "E04", E19: "E04",
};

/** Small deterministic random number generator so sample data is the same on every load. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const t = (mins: number) => `${pad(Math.floor(mins / 60), 2)}:${pad(mins % 60, 2)}`;

export function seedProfiles(now: Date): EmployeeProfile[] {
  return EMPLOYEES.map((e, i) => {
    const r = rng(hash(e.id));
    const city = CITIES[i % CITIES.length];
    const bank = BANKS[i % BANKS.length];
    const first = e.name.split(" ")[0].toLowerCase();
    const year = 1985 + Math.floor(r() * 18);
    const join = new Date(now.getFullYear() - 1 - Math.floor(r() * 4), Math.floor(r() * 12), 1 + Math.floor(r() * 27));
    if (e.designation === "Intern") join.setFullYear(now.getFullYear(), now.getMonth() - 2);
    const docs: EmployeeDocument[] = [];
    const up = ymd(join);
    const kinds = i % 6 === 4 ? ["CNIC", "CV"] : i % 6 === 5 ? ["CNIC", "Father CNIC", "CV"] : ["CNIC", "Father CNIC", "CV", "Last Education"];
    kinds.forEach((k, j) =>
      docs.push({
        id: `${e.id}-D${j}`,
        kind: k as EmployeeDocument["kind"],
        fileName: `${first}_${k.toLowerCase().replace(/ /g, "_")}.${k === "CV" ? "pdf" : "jpg"}`,
        sizeKb: 180 + Math.floor(r() * 900),
        uploadedAt: up,
        verified: i % 5 !== 3,
      }),
    );
    return {
      ...e,
      fatherName: FATHERS[i % FATHERS.length],
      cnic: `35${pad(100 + Math.floor(r() * 899), 3)}-${pad(Math.floor(r() * 9999999), 7)}-${Math.floor(r() * 9) + 1}`,
      dob: `${year}-${pad(1 + Math.floor(r() * 12), 2)}-${pad(1 + Math.floor(r() * 27), 2)}`,
      phone: `03${pad(Math.floor(r() * 50), 2)}-${pad(Math.floor(r() * 9999999), 7)}`,
      whatsapp: `03${pad(Math.floor(r() * 50), 2)}-${pad(Math.floor(r() * 9999999), 7)}`,
      email: `${first}.${e.name.split(" ")[1]?.toLowerCase() ?? "staff"}@pinnacleecom.pk`,
      lastEducation: EDU[i % EDU.length],
      presentAddress: `House ${10 + Math.floor(r() * 300)}, Street ${1 + Math.floor(r() * 30)}, ${["Johar Town", "Model Town", "Iqbal Town", "Gulberg III", "Township", "DHA Phase 4", "Wapda Town"][i % 7]}, Lahore`,
      permanentAddress: `Mohalla ${["Islampura", "Rehmanpura", "Gulshan Colony", "Faisal Town"][i % 4]}, ${city}`,
      city: "Lahore",
      emergencyContact: `03${pad(Math.floor(r() * 50), 2)}-${pad(Math.floor(r() * 9999999), 7)}`,
      joiningDate: ymd(join),
      documents: docs,
      filingStatus: "Active",
      employmentType: e.designation === "Intern" ? "Internship" : i % 9 === 7 ? "Contract" : "Full time",
      bankName: bank,
      accountNo: pad(Math.floor(r() * 1e10), 10) + pad(Math.floor(r() * 1e4), 4),
      bankCity: "Lahore",
      iban: `PK${pad(10 + Math.floor(r() * 89), 2)}${BANK_CODES[bank]}${pad(Math.floor(r() * 1e8), 8)}${pad(Math.floor(r() * 1e8), 8)}`,
      basicSalary: SALARY[e.designation] ?? 60000,
      salaryLocked: i % 3 !== 2,
      supervisorId: SUPERVISOR[e.id],
    };
  });
}

/** Today's fixed pattern so the dashboards and attendance pages tell the same story. */
const TODAY_LATE = ["E05", "E12", "E18"];
const TODAY_ABSENT = ["E15", "E21"];

/** Generate punches for every working day in [from, to]. `now` limits today's punches to what has happened. */
export function seedPunches(ids: string[], from: string, to: string, now: Date, holidays: Holiday[], leaves: LeaveRequest[]): Punch[] {
  const today = ymd(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out: Punch[] = [];
  for (const date of dateRange(from, to)) {
    const d = new Date(date + "T00:00:00");
    if (d.getDay() === 0 || holidays.some((h) => h.date === date)) continue;
    ids.forEach((id, i) => {
      const onLeave = leaves.some((l) => l.employeeId === id && l.stage === "approved" && l.type !== "Short Leave" && l.from <= date && l.to >= date);
      if (onLeave) return;
      let inMin: number, outMin: number;
      if (date === today) {
        if (TODAY_ABSENT.includes(id)) return;
        inMin = TODAY_LATE.includes(id) ? 9 * 60 + 25 + i : id === "E07" ? 8 * 60 + 54 : 8 * 60 + 40 + (i % 18);
        outMin = 17 * 60 + 32 + (i % 25);
        if (inMin > nowMin) return;
        out.push({ employeeId: id, date, checkIn: t(inMin), checkOut: id !== "E07" && outMin <= nowMin ? t(outMin) : undefined });
        return;
      }
      const r = rng(hash(id + date))();
      if (r < 0.03) return; // absent
      inMin = r < 0.13 ? 9 * 60 + 16 + Math.floor(r * 300) : 8 * 60 + 35 + Math.floor(r * 38);
      outMin = 17 * 60 + 30 + Math.floor(rng(hash(date + id))() * 50);
      // A few missing check-outs, which is what correction requests are for
      out.push({ employeeId: id, date, checkIn: t(inMin), checkOut: r > 0.985 ? undefined : t(outMin) });
    });
  }
  return out;
}

export function seedHolidays(): Holiday[] {
  // Fixed-date national holidays. Eid and other moon-based holidays are added by the Super Admin each year.
  return [
    { date: "2026-11-09", name: "Iqbal Day" },
    { date: "2026-12-25", name: "Quaid-e-Azam Day" },
    { date: "2027-02-05", name: "Kashmir Solidarity Day" },
    { date: "2027-03-23", name: "Pakistan Day" },
    { date: "2027-05-01", name: "Labour Day" },
    { date: "2027-08-14", name: "Independence Day" },
  ];
}

function nextWeekday(from: string, weekday: number): string {
  let d = addDays(from, 1);
  while (new Date(d + "T00:00:00").getDay() !== weekday) d = addDays(d, 1);
  return d;
}

export function seedLeaves(now: Date): LeaveRequest[] {
  const today = ymd(now);
  const mon = nextWeekday(today, 1);
  const fri = nextWeekday(today, 5);
  const full = ["pending_sup", "pending_admin", "pending_sa"] as LeaveRequest["path"];
  const t = (step: LeaveRequest["path"][number], byId: string, at: string) => ({ step, byId, at: `${at}T11:00`, decision: "approved" as const });
  return [
    { id: "LV-101", employeeId: "E16", type: "Sick", from: today, to: addDays(today, 1), reason: "Fever, doctor advised rest", submittedAt: today, stage: "approved", path: full,
      trail: [t("pending_sup", "E04", today), t("pending_admin", "E02", today), t("pending_sa", "E01", today)] },
    { id: "LV-102", employeeId: "E20", type: "Annual", from: addDays(today, -1), to: addDays(today, 2), reason: "Family wedding in Multan", submittedAt: addDays(today, -9), stage: "approved",
      path: ["pending_admin", "pending_sa"], trail: [t("pending_admin", "E02", addDays(today, -8)), t("pending_sa", "E01", addDays(today, -7))] },
    { id: "LV-103", employeeId: "E12", type: "Casual", from: mon, to: addDays(mon, 1), reason: "Personal work", submittedAt: today, stage: "pending_sup", path: full, trail: [] },
    { id: "LV-104", employeeId: "E07", type: "Casual", from: fri, to: fri, reason: "Sister's admission at university", submittedAt: today, stage: "pending_admin", path: full,
      trail: [t("pending_sup", "E03", today)] },
    { id: "LV-105", employeeId: "E19", type: "Short Leave", from: today, to: today, hours: "15:30–17:30", reason: "Bank visit", submittedAt: today, stage: "pending_sup", path: full, trail: [] },
    { id: "LV-106", employeeId: "E04", type: "Annual", from: addDays(mon, 7), to: addDays(mon, 12), reason: "Umrah", submittedAt: addDays(today, -1), stage: "pending_sa",
      path: ["pending_admin", "pending_sa"], trail: [t("pending_admin", "E02", today)] },
    { id: "LV-107", employeeId: "E11", type: "Casual", from: addDays(today, -6), to: addDays(today, -6), reason: "Personal", submittedAt: addDays(today, -8), stage: "rejected", path: full,
      trail: [{ step: "pending_sup", byId: "E03", at: `${addDays(today, -7)}T10:00`, decision: "rejected", note: "Month-end targets" }] },
    { id: "LV-108", employeeId: "E07", type: "Sick", from: addDays(today, -20), to: addDays(today, -19), reason: "Flu", submittedAt: addDays(today, -20), stage: "approved", path: full,
      trail: [t("pending_sup", "E03", addDays(today, -20)), t("pending_admin", "E02", addDays(today, -20)), t("pending_sa", "E01", addDays(today, -19))] },
    { id: "LV-109", employeeId: "E09", type: "Casual", from: addDays(mon, 2), to: addDays(mon, 2), reason: "Utility bills and NADRA visit", submittedAt: today, stage: "pending_admin",
      path: ["pending_admin", "pending_sa"], trail: [] },
  ];
}

export function seedCorrections(now: Date): CorrectionRequest[] {
  const today = ymd(now);
  let y = addDays(today, -1);
  if (new Date(y + "T00:00:00").getDay() === 0) y = addDays(y, -1);
  const sa = ["pending_sup", "pending_admin"] as CorrectionRequest["path"];
  return [
    { id: "CR-51", employeeId: "E09", date: y, checkOut: "17:40", reason: "Forgot to check out", submittedAt: today, stage: "pending_admin", path: ["pending_admin"], trail: [] },
    { id: "CR-52", employeeId: "E12", date: addDays(y, -1), checkIn: "08:55", reason: "Biometric device was not working in the morning", submittedAt: today, stage: "pending_sup", path: sa, trail: [] },
    { id: "CR-48", employeeId: "E07", date: addDays(today, -12), checkOut: "17:35", reason: "Phone battery died, could not check out", submittedAt: addDays(today, -11), stage: "approved", path: sa,
      trail: [{ step: "pending_sup", byId: "E03", at: `${addDays(today, -11)}T12:00`, decision: "approved" }, { step: "pending_admin", byId: "E02", at: `${addDays(today, -11)}T15:00`, decision: "approved" }] },
  ];
}

export function seedProfileChanges(now: Date): ProfileChangeRequest[] {
  return [
    { id: "PC-7", employeeId: "E08", field: "Present Address", newValue: "Flat 12, Block C, Askari 11, Lahore", submittedAt: ymd(now), stage: "pending_admin" },
  ];
}

/** Applies the leave pattern for days that are past, so a fresh seed starts at the 1st of last month. */
export function seedRangeStart(now: Date): string {
  return ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1));
}

export function isLateTime(checkIn: string, startMin: number, graceMin: number) {
  return minutesOf(checkIn) > startMin + graceMin;
}
