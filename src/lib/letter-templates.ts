/**
 * Default wording for HR letters. The person making the letter can edit it before issuing.
 */
import type { LetterType } from "./payroll-types";
import { fmtDate } from "./dates";
import { pkr } from "./format";

export interface LetterFields {
  name: string;
  designation: string;
  department: string;
  company: string;
  effective?: string;
  salary?: number;
  newDesignation?: string;
  amount?: number;
  monthLabel?: string;
  reason?: string;
  /** "Other" letter: the custom title the person typed. */
  customSubject?: string;
}

export function letterSubject(t: LetterType, f: LetterFields): string {
  return {
    Offer: `Offer of employment – ${f.designation}`,
    Warning: `Warning letter${f.reason ? ` – ${f.reason.split(/[.\n]/)[0].slice(0, 60)}` : ""}`,
    Fine: `Fine letter – ${f.amount ? pkr(f.amount) : ""}`.trim(),
    Promotion: `Promotion – ${f.newDesignation || f.designation}`,
    Termination: "Termination of employment",
    // "Other" has no fixed subject – the person types their own title.
    Other: f.customSubject?.trim() || "",
  }[t];
}

export function letterBody(t: LetterType, f: LetterFields): string {
  const eff = f.effective ? fmtDate(f.effective, { day: "numeric", month: "long", year: "numeric" }) : "[date]";
  switch (t) {
    case "Offer":
      return `We are pleased to offer you the position of ${f.designation} in the ${f.department} department at ${f.company}.

Your employment will start on ${eff}.${f.salary ? ` Your basic monthly salary will be ${pkr(f.salary)}, paid on the 10th of every month for the previous month.` : " Your salary and benefits will be as discussed and per company policy."}

Office timings are 9:00 AM to 5:30 PM, Monday to Saturday. Your employment is subject to the company's policies, including attendance, leave and the retention policy.

Please sign and return a copy of this letter to confirm your acceptance.`;
    case "Warning":
      return `This letter is a formal warning regarding the following matter:

${f.reason || "[reason]"}

You are expected to follow the company's rules and policies at all times. Any repetition may lead to stricter disciplinary action, including fines or termination, as per company policy.

Please treat this matter seriously.`;
    case "Fine":
      return `This is to inform you that a fine of ${f.amount ? pkr(f.amount) : "[amount]"} has been imposed on you for the following reason:

${f.reason || "[reason]"}

The amount will be deducted from your salary for ${f.monthLabel || "[month]"}. Please make sure this does not happen again.`;
    case "Promotion":
      return `We are pleased to inform you that, in recognition of your performance and dedication, you have been promoted from ${f.designation} to ${f.newDesignation || "[new designation]"}.

The promotion is effective from ${eff}.${f.salary ? ` Your revised basic monthly salary will be ${pkr(f.salary)}.` : " Your revised salary will be communicated by the Accounts department."}

We look forward to your continued contribution to ${f.company}.`;
    case "Termination":
      return `This letter is to inform you that your employment with ${f.company} as ${f.designation} is terminated. Your last working day will be ${eff}.

Reason: ${f.reason || "[reason]"}

Please return all company property and complete the handover before your last working day. Your final settlement will be processed as per company policy.`;
    case "Other":
      return `Dear ${f.name},

[Write the content of this letter here.]

Regards,
${f.company}`;
  }
}
