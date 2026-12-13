/**
 * Staff Excel import row validation (R-35). Pure: takes raw cell values, returns clean rows or error messages.
 * The importer (server) adds database checks (staff number / NIC already in the system) on top of this.
 */
import { parseNic, normalizeNic } from "./nic";
import { parseDateCell } from "./importRows";

export const STAFF_IMPORT_COLUMNS = [
  "staffNo",
  "fullName",
  "nameWithInitials",
  "nic",
  "gender",
  "type",
  "dob",
  "serviceGrade",
  "phone",
  "firstAppointmentDate",
  "joinedSchoolDate",
  "exitDate",
  "exitType",
  "academicQualifications",
  "professionalQualifications",
] as const;

export type StaffImportColumn = (typeof STAFF_IMPORT_COLUMNS)[number];

export type ImportedQualification = { kind: "ACADEMIC" | "PROFESSIONAL"; title: string; institution: string | null; year: number | null };

export type StaffImportRow = {
  staffNo: string;
  fullName: string;
  nameWithInitials: string | null;
  nic: string;
  gender: "MALE" | "FEMALE";
  type: "TEACHING" | "NON_TEACHING";
  dob: Date | null;
  serviceGrade: string | null;
  phone: string | null;
  firstAppointmentDate: Date | null;
  joinedSchoolDate: Date | null;
  exitDate: Date | null;
  exitType: "TRANSFER" | "RETIREMENT" | "RESIGNATION" | null;
  qualifications: ImportedQualification[];
};

export type StaffRowResult = { ok: true; value: StaffImportRow } | { ok: false; errors: string[] };

const text = (v: unknown): string => (v == null || v instanceof Date ? "" : String(v).trim());
const blank = (v: unknown) => v == null || (!(v instanceof Date) && String(v).trim() === "");

/**
 * Reads a qualifications cell: items separated by ";", each "Title (Institution, Year)".
 * Institution and year are optional: "B.Ed; PGDE (NIE, 2010); Diploma (2004)".
 */
export function parseQualifications(cell: unknown, kind: ImportedQualification["kind"], errors: string[]): ImportedQualification[] {
  const s = text(cell);
  if (!s) return [];
  const out: ImportedQualification[] = [];
  for (const part of s.split(";").map((p) => p.trim()).filter(Boolean)) {
    const m = /^(.*?)\s*(?:\(([^()]*)\))?$/.exec(part);
    const title = (m?.[1] ?? part).trim();
    if (title.length < 2) {
      errors.push(`Qualification "${part}" needs a title`);
      continue;
    }
    let institution: string | null = null;
    let year: number | null = null;
    const inner = m?.[2]?.trim();
    if (inner) {
      const bits = inner.split(",").map((b) => b.trim()).filter(Boolean);
      const last = bits[bits.length - 1];
      if (last && /^\d{4}$/.test(last)) {
        year = Number(last);
        bits.pop();
        if (year < 1950 || year > 2040) errors.push(`Qualification "${title}" has an unlikely year ${year}`);
      }
      institution = bits.join(", ") || null;
    }
    out.push({ kind, title: title.slice(0, 150), institution: institution?.slice(0, 150) ?? null, year });
  }
  return out;
}

function optionalDate(raw: Record<string, unknown>, key: StaffImportColumn, label: string, errors: string[]): Date | null {
  if (blank(raw[key])) return null;
  const d = parseDateCell(raw[key]);
  if (!d) errors.push(`${label} is not a valid date (use DD/MM/YYYY)`);
  return d;
}

export function parseStaffRow(raw: Record<string, unknown>): StaffRowResult {
  const errors: string[] = [];

  const staffNo = text(raw.staffNo);
  if (!staffNo) errors.push("Staff no is required");
  else if (staffNo.length > 30) errors.push("Staff no is longer than 30 characters");
  const fullName = text(raw.fullName);
  if (fullName.length < 3) errors.push("Full name is required");

  const nicRaw = text(raw.nic);
  let nic = "";
  if (!nicRaw) errors.push("NIC is required for staff");
  else if (!parseNic(nicRaw)) errors.push("NIC is not a valid old (9 digits + V/X) or new (12 digits) number");
  else nic = normalizeNic(nicRaw);

  const g = text(raw.gender).toUpperCase();
  const gender = g.startsWith("M") ? "MALE" : g.startsWith("F") ? "FEMALE" : null;
  if (!gender) errors.push("Gender must be Male or Female");

  const t = text(raw.type).toUpperCase().replace(/[\s_-]+/g, "");
  const type = t === "" || t === "TEACHING" || t === "TEACHER" ? "TEACHING" : t === "NONTEACHING" ? "NON_TEACHING" : null;
  if (!type) errors.push("Type must be Teaching or Non-teaching");

  const dob = optionalDate(raw, "dob", "Date of birth", errors);
  const firstAppointmentDate = optionalDate(raw, "firstAppointmentDate", "First appointment date", errors);
  const joinedSchoolDate = optionalDate(raw, "joinedSchoolDate", "Date joined this school", errors);
  const exitDate = optionalDate(raw, "exitDate", "Exit date", errors);
  if (dob && firstAppointmentDate && firstAppointmentDate < dob) errors.push("First appointment is before date of birth");
  if (firstAppointmentDate && joinedSchoolDate && joinedSchoolDate < firstAppointmentDate) errors.push("Date joined this school is before the first appointment");
  if (joinedSchoolDate && exitDate && exitDate < joinedSchoolDate) errors.push("Exit date is before the date joined this school");

  const e = text(raw.exitType).toUpperCase();
  const exitType = e === "" ? null : e === "TRANSFER" || e === "RETIREMENT" || e === "RESIGNATION" ? e : undefined;
  if (exitType === undefined) errors.push("Exit type must be Transfer, Retirement or Resignation");
  if (exitDate && exitType === null) errors.push("Exit type is required when an exit date is given");
  if (exitType && !exitDate && blank(raw.exitDate)) errors.push("Exit date is required when an exit type is given");

  const qualifications = [
    ...parseQualifications(raw.academicQualifications, "ACADEMIC", errors),
    ...parseQualifications(raw.professionalQualifications, "PROFESSIONAL", errors),
  ];

  const phone = text(raw.phone);
  if (phone.length > 20) errors.push("Phone is longer than 20 characters");

  if (errors.length || !gender || !type || exitType === undefined) return { ok: false, errors };
  return {
    ok: true,
    value: {
      staffNo,
      fullName: fullName.slice(0, 150),
      nameWithInitials: text(raw.nameWithInitials).slice(0, 100) || null,
      nic,
      gender,
      type,
      dob,
      serviceGrade: text(raw.serviceGrade).slice(0, 60) || null,
      phone: phone || null,
      firstAppointmentDate,
      joinedSchoolDate,
      exitDate,
      exitType,
      qualifications,
    },
  };
}

/** Flags a key repeated inside one file. `label` names the key in the message, e.g. "Staff no". */
export function findDuplicateKeys(rows: { rowNumber: number; key: string }[], label: string): Map<number, string> {
  const seen = new Map<string, number>();
  const dupes = new Map<number, string>();
  for (const r of rows) {
    const first = seen.get(r.key);
    if (first === undefined) seen.set(r.key, r.rowNumber);
    else dupes.set(r.rowNumber, `${label} ${r.key} is already used on row ${first} of this file`);
  }
  return dupes;
}
