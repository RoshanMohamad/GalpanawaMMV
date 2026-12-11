/**
 * Leaving and Character certificates (R-31). Pure functions.
 * ⚠ Open question 8: the school's wording and serial number format are placeholders until a sample is provided.
 */

export type CertKind = "LEAVING" | "CHARACTER";

export const CERT_LABEL: Record<CertKind, string> = { LEAVING: "Leaving Certificate", CHARACTER: "Character Certificate" };
export const SERIAL_PREFIX: Record<CertKind, string> = { LEAVING: "LC", CHARACTER: "CC" };
export const CONDUCT_OPTIONS = ["Excellent", "Very good", "Good", "Satisfactory"] as const;

/** LC-2026-0007: prefix, year of issue, running number. Numbers are never reused. */
export function formatSerial(kind: CertKind, year: number, n: number): string {
  return `${SERIAL_PREFIX[kind]}-${year}-${String(n).padStart(4, "0")}`;
}

export function parseSerial(s: string): { kind: CertKind; year: number; n: number } | null {
  const m = /^(LC|CC)-(\d{4})-(\d{4,})$/.exec(s);
  if (!m) return null;
  return { kind: m[1] === "LC" ? "LEAVING" : "CHARACTER", year: Number(m[2]), n: Number(m[3]) };
}

/** "11 years 3 months" between two dates (whole months, never negative). */
export function durationText(from: Date, to: Date): string {
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
  if (to.getUTCDate() < from.getUTCDate()) months--;
  months = Math.max(months, 0);
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = [y ? `${y} year${y === 1 ? "" : "s"}` : "", m ? `${m} month${m === 1 ? "" : "s"}` : ""].filter(Boolean);
  return parts.length ? parts.join(" ") : "less than a month";
}

/** Why a certificate cannot be drafted yet, or null when it can. */
export function certificateBlocker(kind: CertKind, s: { leavingDate: Date | null; admissionDate: Date }): string | null {
  if (kind === "LEAVING") {
    if (!s.leavingDate) return "A leaving certificate needs a date of leaving. Record it on the student page first.";
    if (s.leavingDate < s.admissionDate) return "The date of leaving is before the admission date.";
  }
  return null;
}

export type CertificateData = {
  fullName: string;
  nameWithInitials: string;
  admissionNo: string;
  dob: string; // ISO date
  admissionDate: string;
  leavingDate: string | null;
  leavingReason: string | null;
  lastClass: string | null;
  schoolPeriod: string;
  conduct: string;
  remarks: string | null;
  purpose: string | null;
  activities: string[];
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

export function buildCertificateData(
  kind: CertKind,
  s: { fullName: string; nameWithInitials: string; admissionNo: string; dob: Date; admissionDate: Date; leavingDate: Date | null; leavingReason: string | null },
  extras: { lastClass: string | null; conduct: string; remarks?: string | null; purpose?: string | null; activities?: string[] },
  today: Date,
): CertificateData {
  const end = s.leavingDate ?? today;
  return {
    fullName: s.fullName,
    nameWithInitials: s.nameWithInitials,
    admissionNo: s.admissionNo,
    dob: iso(s.dob),
    admissionDate: iso(s.admissionDate),
    leavingDate: s.leavingDate ? iso(s.leavingDate) : null,
    leavingReason: kind === "LEAVING" ? s.leavingReason : null,
    lastClass: extras.lastClass,
    schoolPeriod: durationText(s.admissionDate, end),
    conduct: extras.conduct,
    remarks: extras.remarks?.trim() || null,
    purpose: kind === "CHARACTER" ? extras.purpose?.trim() || null : null,
    activities: kind === "CHARACTER" ? (extras.activities ?? []) : [],
  };
}

const display = (isoDate: string) => `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`;

/** The certificate wording, one string per paragraph. Used by both the screen preview and the PDF so they never differ. */
export function certificateParagraphs(kind: CertKind, d: CertificateData): string[] {
  const who = `${d.fullName} (${d.nameWithInitials}), Admission No. ${d.admissionNo}, born on ${display(d.dob)}`;
  const stay = d.leavingDate ? `from ${display(d.admissionDate)} to ${display(d.leavingDate)}, a period of ${d.schoolPeriod}` : `from ${display(d.admissionDate)} to date, a period of ${d.schoolPeriod}`;
  const out: string[] = [];
  if (kind === "LEAVING") {
    out.push(`This is to certify that ${who}, was a student of this school ${stay}.`);
    if (d.lastClass) out.push(`The class in which the student last studied was ${d.lastClass}.`);
    if (d.leavingReason) out.push(`Reason for leaving: ${d.leavingReason}.`);
    out.push(`The conduct and character of the student during this period were ${d.conduct.toLowerCase()}.`);
  } else {
    out.push(`This is to certify that ${who}, ${d.leavingDate ? "was" : "is"} a student of this school ${stay}.`);
    if (d.lastClass) out.push(`${d.leavingDate ? "The class in which the student last studied was" : "The student is currently in"} ${d.lastClass}.`);
    out.push(`During this period the conduct and character of the student were ${d.conduct.toLowerCase()}.`);
    if (d.activities.length) out.push(`Co-curricular activities: ${d.activities.join("; ")}.`);
    if (d.purpose) out.push(`This certificate is issued at the request of the student's guardian for the purpose of: ${d.purpose}.`);
  }
  if (d.remarks) out.push(d.remarks);
  return out;
}
