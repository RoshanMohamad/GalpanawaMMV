/**
 * Term-exam marks Excel import (R-35). Pure: parses one row of the wide template
 * (admissionNo, year, term, then one column per subject) and matches subject headers.
 * The importer (server) checks enrolment, term lock and which subjects the student sits.
 */
import { parseMarkInput } from "./termSheet";

export const MARKS_FIXED_COLUMNS = ["admissionNo", "year", "term"] as const;

export type ImportedMark = { header: string; mark: number | null; absent: boolean };
export type MarksImportRow = { admissionNo: string; year: number; term: 1 | 2 | 3; marks: ImportedMark[] };
export type MarksRowResult = { ok: true; value: MarksImportRow } | { ok: false; errors: string[] };

const str = (v: unknown) => (v == null || v instanceof Date ? "" : String(v).trim());

/** One row: blank subject cells mean "not sat / not entered" and are left alone. A row with no marks at all comes back with `marks: []`. */
export function parseMarksRow(raw: Record<string, unknown>, subjects: Record<string, unknown>): MarksRowResult {
  const errors: string[] = [];
  const admissionNo = str(raw.admissionNo);
  if (!admissionNo) errors.push("Admission no is required");
  const year = Number(str(raw.year));
  if (!Number.isInteger(year) || year < 2010 || year > 2040) errors.push("Year must be between 2010 and 2040");
  const term = Number(str(raw.term));
  if (term !== 1 && term !== 2 && term !== 3) errors.push("Term must be 1, 2 or 3");

  const marks: ImportedMark[] = [];
  for (const [header, value] of Object.entries(subjects)) {
    const p = parseMarkInput(str(value));
    if (p.kind === "blank") continue;
    if (p.kind === "invalid") errors.push(`${header}: "${str(value)}" — ${p.reason}`);
    else marks.push({ header, mark: p.kind === "mark" ? p.mark : null, absent: p.kind === "absent" });
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { admissionNo, year, term: term as 1 | 2 | 3, marks } };
}

/**
 * Matches each subject column header to a subject by code, then by name (case and spacing ignored).
 * Returns the matches and the headers that match nothing or more than one subject.
 */
export function matchSubjectHeaders(
  headers: readonly string[],
  subjects: readonly { id: string; code: string; name: string }[],
): { matched: Map<string, string>; unknown: string[] } {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const byCode = new Map(subjects.map((s) => [norm(s.code), s.id]));
  const byName = new Map<string, string[]>();
  for (const s of subjects) byName.set(norm(s.name), [...(byName.get(norm(s.name)) ?? []), s.id]);
  const matched = new Map<string, string>();
  const unknown: string[] = [];
  for (const h of headers) {
    const code = byCode.get(norm(h));
    const names = byName.get(norm(h));
    const id = code ?? (names?.length === 1 ? names[0] : undefined);
    if (id) matched.set(h, id);
    else unknown.push(h);
  }
  return { matched, unknown };
}

/** Text shown in the audit log for a mark: "AB", "75" or "" (blank). */
export function markText(m: { mark: number | null; absent: boolean } | null | undefined): string {
  if (!m) return "";
  return m.absent ? "AB" : m.mark === null ? "" : String(m.mark);
}
