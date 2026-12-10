/**
 * HRM records (Phase 2). Each interface maps to one database table later.
 * Dates are stored as "YYYY-MM-DD" and times as "HH:MM" (24-hour), the same way they will be stored in PostgreSQL.
 */
import type { Employee } from "./types";

export type DocKind = "Picture" | "CNIC" | "Father CNIC" | "CV" | "Last Education" | "Other";
export const DOC_KINDS: DocKind[] = ["CNIC", "Father CNIC", "CV", "Last Education", "Other"];

export interface EmployeeDocument {
  id: string;
  kind: DocKind;
  fileName: string;
  sizeKb: number;
  uploadedAt: string; // YYYY-MM-DD
  verified: boolean;
}

export type EmploymentType = "Full time" | "Contract" | "Internship" | "Temporary";
export type FilingStatus = "Active" | "In-Active";

export interface EmployeeProfile extends Employee {
  fatherName: string;
  cnic: string; // 35202-1234567-1
  dob: string; // YYYY-MM-DD
  phone: string;
  whatsapp: string;
  email: string;
  lastEducation: string;
  presentAddress: string;
  permanentAddress: string;
  city: string;
  emergencyContact: string;
  joiningDate: string;
  /** Data URL of the picture (sample only; real files go to storage). */
  picture?: string;
  documents: EmployeeDocument[];
  filingStatus: FilingStatus;
  employmentType: EmploymentType;
  bankName: string;
  accountNo: string;
  bankCity: string;
  iban: string;
  basicSalary: number;
  /** When locked, only Super Admin can change the salary. */
  salaryLocked: boolean;
}

/** One row per employee per day with punches. Status is worked out from punches, leaves and holidays. */
export interface Punch {
  employeeId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  /** Set when Super Admin or Admin edits the record by hand. */
  editedBy?: string;
}

export type DayStatus = "present" | "late" | "absent" | "leave" | "holiday" | "off" | "upcoming";

export type LeaveType = "Casual" | "Sick" | "Annual" | "Short Leave";

export type RequestStage = "pending_l1" | "pending_l2" | "approved" | "rejected";

export interface LeaveRequest {
  id: string;
  employeeId: string;
  type: LeaveType;
  from: string;
  to: string;
  /** Short leave only */
  hours?: string;
  reason: string;
  submittedAt: string;
  stage: RequestStage;
  decidedBy?: string;
}

export interface CorrectionRequest {
  id: string;
  employeeId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  reason: string;
  submittedAt: string;
  stage: RequestStage;
  decidedBy?: string;
}

export interface ProfileChangeRequest {
  id: string;
  employeeId: string;
  field: "Contact #" | "WhatsApp #" | "Email" | "Present Address" | "Emergency Contact";
  newValue: string;
  submittedAt: string;
  stage: RequestStage;
}

export interface Holiday {
  date: string;
  name: string;
}
