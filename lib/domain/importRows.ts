/**
 * Excel import row validation (R-35). Pure: takes raw cell values, returns clean rows or error messages.
 * The importer (server) adds database checks (duplicates, year exists) on top of this.
 */
import { parseNic, normalizeNic } from "./nic";
import { parseDisplayDate } from "./dates";

export const STUDENT_IMPORT_COLUMNS = [
  "admissionNo",
  "fullName",
  "nameWithInitials",
  "gender",
  "dob",
  "admissionDate",
  "nic",
  "religion",
  "address",
  "year",
  "grade",
  "class",
  "medium",
  "guardianName",
  "guardianRelationship",
  "guardianPhone",
  "leavingDate",
  "leavingReason",
] as const;

export type StudentImportColumn = (typeof STUDENT_IMPORT_COLUMNS)[number];

export type StudentImportRow = {
  admissionNo: string;
  fullName: string;
  nameWithInitials: string;
  gender: "MALE" | "FEMALE";
  dob: Date;
  admissionDate: Date;
  nic: string | null;
  religion: string | null;
  address: string | null;
  enrolment: { year: number; grade: number; className: string; medium: "TAMIL" | "SINHALA" | "ENGLISH" } | null;
  guardian: { name: string; relationship: string; phone: string | null } | null;
  leavingDate: Date | null;
  leavingReason: string | null;
};

export type RowResult = { ok: true; value: StudentImportRow } | { ok: false; errors: string[] };

/** Accepts a Date (Excel date cell), "YYYY-MM-DD", "DD/MM/YYYY" or an Excel serial number. */
export function parseDateCell(v: unknown): Date | null {
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return null;
    return new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  }
  if (typeof v === "number" && v > 1 && v < 80000) {
    return new Date(Math.round((v - 25569) * 86400000)); // Excel serial → UTC date
  }
  if (typeof v === "string") {
    const s = v.trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (iso) {
      const d = new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3]));
      return d.getUTCMonth() === +iso[2] - 1 && d.getUTCDate() === +iso[3] ? d : null;
    }
    return parseDisplayDate(s);
  }
  return null;
}

const text = (v: unknown): string => (v == null ? "" : String(v instanceof Date ? "" : v).trim());
const MEDIA = { TAMIL: "TAMIL", SINHALA: "SINHALA", ENGLISH: "ENGLISH" } as const;

export function parseStudentRow(raw: Record<string, unknown>): RowResult {
  const errors: string[] = [];
  const need = (key: StudentImportColumn, label: string) => {
    const s = text(raw[key]);
    if (!s) errors.push(`${label} is required`);
    return s;
  };

  const admissionNo = need("admissionNo", "Admission no");
  const fullName = need("fullName", "Full name");
  const nameWithInitials = text(raw.nameWithInitials) || fullName;

  const g = text(raw.gender).toUpperCase();
  const gender = g.startsWith("M") ? "MALE" : g.startsWith("F") ? "FEMALE" : null;
  if (!gender) errors.push("Gender must be Male or Female");

  const dob = parseDateCell(raw.dob);
  if (!dob) errors.push("Date of birth is missing or not a valid date (use DD/MM/YYYY)");
  const admissionDate = parseDateCell(raw.admissionDate);
  if (!admissionDate) errors.push("Admission date is missing or not a valid date");
  if (dob && admissionDate && admissionDate < dob) errors.push("Admission date is before date of birth");

  const nicRaw = text(raw.nic);
  let nic: string | null = null;
  if (nicRaw) {
    if (parseNic(nicRaw)) nic = normalizeNic(nicRaw);
    else errors.push("NIC is not a valid old (9 digits + V/X) or new (12 digits) number");
  }

  let enrolment: StudentImportRow["enrolment"] = null;
  const yearS = text(raw.year);
  const gradeS = text(raw.grade);
  const classS = text(raw.class);
  if (yearS || gradeS || classS) {
    const year = Number(yearS);
    const grade = Number(gradeS);
    const medium = MEDIA[(text(raw.medium).toUpperCase() || "TAMIL") as keyof typeof MEDIA];
    const before = errors.length;
    if (!Number.isInteger(year) || year < 2010 || year > 2040) errors.push("Year must be 2010–2040");
    if (!Number.isInteger(grade) || grade < 1 || grade > 13) errors.push("Grade must be 1–13");
    if (!classS) errors.push("Class (e.g. A) is required when year/grade are given");
    if (!medium) errors.push("Medium must be Tamil, Sinhala or English");
    if (errors.length === before) enrolment = { year, grade, className: classS.toUpperCase(), medium };
  }

  const guardianName = text(raw.guardianName);
  const guardian = guardianName
    ? { name: guardianName, relationship: text(raw.guardianRelationship) || "Guardian", phone: text(raw.guardianPhone) || null }
    : null;

  const leavingRaw = raw.leavingDate;
  const leavingDate = leavingRaw == null || text(leavingRaw) === "" ? null : parseDateCell(leavingRaw);
  if (leavingRaw != null && text(leavingRaw) !== "" && !leavingDate) errors.push("Leaving date is not a valid date");

  if (errors.length || !gender || !dob || !admissionDate) return { ok: false, errors };
  return {
    ok: true,
    value: {
      admissionNo,
      fullName,
      nameWithInitials,
      gender,
      dob,
      admissionDate,
      nic,
      religion: text(raw.religion) || null,
      address: text(raw.address) || null,
      enrolment,
      guardian,
      leavingDate,
      leavingReason: text(raw.leavingReason) || null,
    },
  };
}

/** Flag admission numbers repeated inside one file (row numbers are the Excel row, header = 1). */
export function findDuplicateAdmissions(rows: { rowNumber: number; admissionNo: string }[]): Map<number, string> {
  const seen = new Map<string, number>();
  const dupes = new Map<number, string>();
  for (const r of rows) {
    const first = seen.get(r.admissionNo);
    if (first === undefined) seen.set(r.admissionNo, r.rowNumber);
    else dupes.set(r.rowNumber, `Admission no ${r.admissionNo} is already used on row ${first} of this file`);
  }
  return dupes;
}
