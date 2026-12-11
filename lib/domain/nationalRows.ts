/**
 * Row validation for national exam results, used by the Excel import and the manual entry forms (R-21 to R-23).
 * Pure: takes raw cell values, returns clean rows or error messages.
 */
import { AL_GRADES, OL_GRADES, type ExamKind, type SubjectGrade } from "./nationalExams";

export const FIXED_COLUMNS: Record<ExamKind, readonly string[]> = {
  scholarship: ["admissionNo", "year", "indexNo", "totalMarks", "district", "medium"],
  ol: ["admissionNo", "year", "indexNo", "attempt"],
  al: ["admissionNo", "year", "indexNo", "stream", "zScore", "districtRank", "islandRank", "universityEligible", "notes"],
};

export type Raw = Record<string, unknown>;
export type MediumValue = "TAMIL" | "SINHALA" | "ENGLISH";

export type ScholarshipRow = { kind: "scholarship"; admissionNo: string; year: number; indexNo: string; totalMarks: number; district: string; medium: MediumValue };
export type OLRow = { kind: "ol"; admissionNo: string; year: number; indexNo: string; attempt: number; grades: SubjectGrade[] };
export type ALRow = { kind: "al"; admissionNo: string; year: number; indexNo: string; stream: string; zScore: number | null; districtRank: number | null; islandRank: number | null; universityEligible: boolean | null; notes: string | null; grades: SubjectGrade[] };
export type NationalRow = ScholarshipRow | OLRow | ALRow;
export type RowResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const str = (v: unknown) => (v == null ? "" : String(v).trim());
const num = (v: unknown): number | null => {
  const s = str(v).replace(/,/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
};

function common(raw: Raw, errors: string[]) {
  const admissionNo = str(raw.admissionNo);
  if (!admissionNo) errors.push("Admission no is required");
  const year = num(raw.year);
  if (year == null || Number.isNaN(year) || !Number.isInteger(year) || year < 2010 || year > 2040) errors.push("Year must be between 2010 and 2040");
  const indexNo = str(raw.indexNo);
  if (!indexNo) errors.push("Index number is required");
  else if (!/^[A-Za-z0-9\-\/]{3,20}$/.test(indexNo)) errors.push("Index number may only have letters, digits, - and /");
  return { admissionNo, year: year as number, indexNo };
}

export function parseMedium(v: unknown): MediumValue | null {
  const s = str(v).toLowerCase();
  return s === "tamil" ? "TAMIL" : s === "sinhala" ? "SINHALA" : s === "english" ? "ENGLISH" : null;
}

export function parseScholarshipRow(raw: Raw): RowResult<ScholarshipRow> {
  const errors: string[] = [];
  const c = common(raw, errors);
  const total = num(raw.totalMarks);
  if (total == null || Number.isNaN(total) || !Number.isInteger(total) || total < 0 || total > 200) errors.push("Total marks must be a whole number from 0 to 200");
  const district = str(raw.district);
  if (!district) errors.push("District is required (the cut-off depends on it)");
  const medium = parseMedium(raw.medium);
  if (!medium) errors.push("Medium must be Tamil, Sinhala or English");
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { kind: "scholarship", ...c, totalMarks: total as number, district, medium: medium as MediumValue } };
}

/** Turns a subject → grade map into a checked list. Blank cells mean the subject was not sat. */
export function parseGrades(subjects: Record<string, unknown>, allowed: readonly string[], errors: string[]): SubjectGrade[] {
  const out: SubjectGrade[] = [];
  const seen = new Set<string>();
  for (const [name, value] of Object.entries(subjects)) {
    const grade = str(value).toUpperCase();
    if (grade === "") continue;
    const subject = name.trim().replace(/\s+/g, " ");
    if (!subject) continue;
    if (!allowed.includes(grade)) {
      errors.push(`${subject}: grade "${grade}" is not one of ${allowed.join(", ")}`);
      continue;
    }
    const key = subject.toLowerCase();
    if (seen.has(key)) {
      errors.push(`${subject} appears twice`);
      continue;
    }
    seen.add(key);
    out.push({ subject, grade });
  }
  if (out.length === 0 && errors.length === 0) errors.push("No subject grades found");
  return out;
}

export function parseOLRow(raw: Raw, subjects: Record<string, unknown>): RowResult<OLRow> {
  const errors: string[] = [];
  const c = common(raw, errors);
  const attempt = raw.attempt == null || str(raw.attempt) === "" ? 1 : num(raw.attempt);
  if (attempt == null || Number.isNaN(attempt) || !Number.isInteger(attempt) || attempt < 1 || attempt > 5) errors.push("Attempt must be 1 to 5");
  const grades = parseGrades(subjects, OL_GRADES, errors);
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { kind: "ol", ...c, attempt: attempt as number, grades } };
}

export function parseBoolean(v: unknown): boolean | null | undefined {
  const s = str(v).toLowerCase();
  if (s === "") return null;
  if (["yes", "y", "true", "1", "eligible"].includes(s)) return true;
  if (["no", "n", "false", "0", "not eligible"].includes(s)) return false;
  return undefined;
}

export function parseALRow(raw: Raw, subjects: Record<string, unknown>): RowResult<ALRow> {
  const errors: string[] = [];
  const c = common(raw, errors);
  const stream = str(raw.stream);
  if (!stream) errors.push("Stream is required");
  const z = num(raw.zScore);
  if (z != null && (Number.isNaN(z) || z < -5 || z > 5)) errors.push("Z-score must be a number between -5 and 5");
  const rank = (v: unknown, label: string) => {
    const n = num(v);
    if (n == null) return null;
    if (Number.isNaN(n) || !Number.isInteger(n) || n < 1) {
      errors.push(`${label} must be a whole number of 1 or more`);
      return null;
    }
    return n;
  };
  const districtRank = rank(raw.districtRank, "District rank");
  const islandRank = rank(raw.islandRank, "Island rank");
  const eligible = parseBoolean(raw.universityEligible);
  if (eligible === undefined) errors.push("University eligible must be Yes, No or blank");
  const grades = parseGrades(subjects, AL_GRADES, errors);
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { kind: "al", ...c, stream, zScore: z, districtRank, islandRank, universityEligible: eligible as boolean | null, notes: str(raw.notes) || null, grades } };
}

export function parseNationalRow(kind: ExamKind, raw: Raw, subjects: Record<string, unknown>): RowResult<NationalRow> {
  if (kind === "scholarship") return parseScholarshipRow(raw);
  return kind === "ol" ? parseOLRow(raw, subjects) : parseALRow(raw, subjects);
}

/** Parse "Mathematics A" / "Tamil: B" / "Science = C" lines from the manual entry box. */
export function parseSubjectLines(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n|,|;/)) {
    const m = /^\s*(.+?)\s*[:=\s]\s*([A-Za-z])\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
    else if (line.trim()) out[line.trim()] = "?";
  }
  return out;
}

/** Duplicate (year, index number) pairs in one file: row number → message. */
export function findDuplicateIndexes(rows: readonly { rowNumber: number; year: number; indexNo: string }[]): Map<number, string> {
  const first = new Map<string, number>();
  const out = new Map<number, string>();
  for (const r of rows) {
    const key = `${r.year}|${r.indexNo.toLowerCase()}`;
    const seen = first.get(key);
    if (seen) out.set(r.rowNumber, `Index number ${r.indexNo} (${r.year}) already appears on row ${seen}`);
    else first.set(key, r.rowNumber);
  }
  return out;
}
