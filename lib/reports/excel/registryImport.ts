import "server-only";
import ExcelJS from "exceljs";
import { STAFF_IMPORT_COLUMNS } from "@/lib/domain/staffImportRows";
import { MARKS_FIXED_COLUMNS } from "@/lib/domain/marksImportRows";
import { cellValue } from "./studentImport";

/** Columns in the marks template that are only there to help the person typing; the importer ignores them. */
export const MARKS_IGNORED_COLUMNS = ["studentName"] as const;

function styleSheet(ws: ExcelJS.Worksheet, width = 20) {
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2E3192" } };
  ws.getRow(2).font = { italic: true, color: { argb: "FF64748B" } };
  ws.columns.forEach((col) => (col.width = width));
  ws.views = [{ state: "frozen", ySplit: 2 }];
}

function readMe(wb: ExcelJS.Workbook, lines: string[]) {
  const notes = wb.addWorksheet("Read me");
  notes.addRows(lines.map((l) => [l]));
  notes.getColumn(1).width = 120;
}

const STAFF_HELP: Record<string, string> = {
  staffNo: "Required, unique",
  fullName: "Required",
  nameWithInitials: "Optional",
  nic: "Required, old or new format",
  gender: "Male or Female",
  type: "Teaching / Non-teaching",
  dob: "DD/MM/YYYY",
  serviceGrade: "e.g. SLTS 2-II",
  phone: "Optional",
  firstAppointmentDate: "DD/MM/YYYY",
  joinedSchoolDate: "DD/MM/YYYY",
  exitDate: "Only if the person left",
  exitType: "Transfer / Retirement / Resignation",
  academicQualifications: "Title (Institution, Year); …",
  professionalQualifications: "Title (Institution, Year); …",
};

/** Blank staff template with a fake example row. */
export async function buildStaffTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Staff");
  ws.addRow([...STAFF_IMPORT_COLUMNS]);
  ws.addRow(STAFF_IMPORT_COLUMNS.map((c) => STAFF_HELP[c]));
  ws.addRow([
    "EXAMPLE-T01", "Abdul Cader Mohamed Nazeer", "A. C. M. Nazeer", "781234567V", "Male", "Teaching", "12/03/1978", "SLTS 2-II",
    "0771234567", "01/02/2003", "15/01/2010", "", "", "B.Sc (University of Peradeniya, 2002)", "PGDE (NIE, 2006)",
  ]);
  styleSheet(ws);
  readMe(wb, [
    "Row 1 is the column names — do not change them.",
    "Row 2 is help text and row 3 is an example. Delete both, then paste your staff from row 2.",
    "Dates: DD/MM/YYYY. NIC is required for staff. Leave exit date and exit type blank for current staff.",
    "Qualifications: separate several with “;”. Institution and year in brackets are optional, e.g. B.Ed; PGDE (NIE, 2010).",
    "Staff numbers and NICs already in the system are skipped, never overwritten.",
    "Always run “Check only” first: the report lists every row with a problem.",
  ]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export type MarksTemplateInput = {
  subjects: { code: string; name: string }[];
  /** Optional: prefill one class's students for a year and term. */
  prefill?: { year: number; term: number; students: { admissionNo: string; name: string }[] };
};

/** Marks template: fixed columns, then one column per subject code. */
export async function buildMarksTemplate({ subjects, prefill }: MarksTemplateInput): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Marks");
  ws.addRow([...MARKS_FIXED_COLUMNS, ...MARKS_IGNORED_COLUMNS, ...subjects.map((s) => s.code)]);
  ws.addRow(["Required — must already exist", "School year", "1, 2 or 3", "For reference only", ...subjects.map((s) => `${s.name}: 0–100, AB, blank`)]);
  if (prefill && prefill.students.length > 0) {
    for (const s of prefill.students) ws.addRow([s.admissionNo, prefill.year, prefill.term, s.name]);
  } else {
    ws.addRow(["EXAMPLE-001", 2018, 1, "Example student", ...subjects.map((_, i) => (i === 1 ? "AB" : 40 + ((i * 7) % 55)))]);
  }
  styleSheet(ws, 14);
  ws.getColumn(4).width = 32;
  readMe(wb, [
    "Row 1 is the column names. Keep admissionNo, year and term; every column after studentName is a subject.",
    "Subject columns can be a subject code or the exact subject name from Settings › Subjects. Remove columns you do not need.",
    "Marks: 0–100 (one decimal allowed), AB for absent, blank when not sat or not known. Blank cells never delete a saved mark.",
    "Row 2 is help text. Delete the example row if there is one.",
    "The student must already be in a class for that year. Locked terms are refused; ask the Principal to unlock first.",
    "Importing again replaces marks that differ; every change to an existing mark is written to the audit log.",
    "Always run “Check only” first: the report lists every row with a problem.",
  ]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export type SheetRow = { rowNumber: number; raw: Record<string, unknown>; extra: Record<string, unknown> };

/**
 * Reads the first sheet. Known columns go to `raw` (case-insensitive header match); when `extras` is on,
 * every other header goes to `extra` (subject columns). Skips the help row and EXAMPLE- rows.
 */
export async function readSheet(
  buffer: Buffer,
  opts: { columns: readonly string[]; keyColumn: string; extras?: boolean; ignore?: readonly string[] },
): Promise<{ rows: SheetRow[]; extraHeaders: string[] }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0];
  if (!ws) return { rows: [], extraHeaders: [] };
  const known = new Map(opts.columns.map((c) => [c.toLowerCase(), c]));
  const ignore = new Set((opts.ignore ?? []).map((c) => c.toLowerCase()));
  const headers: ({ known: string } | { extra: string } | null)[] = [];
  const extraHeaders: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: false }, (cell, col) => {
    const h = String(cellValue(cell.value) ?? "").trim();
    if (!h || ignore.has(h.toLowerCase())) return;
    const k = known.get(h.toLowerCase());
    if (k) headers[col] = { known: k };
    else if (opts.extras) {
      headers[col] = { extra: h };
      extraHeaders.push(h);
    }
  });
  const rows: SheetRow[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const raw: Record<string, unknown> = {};
    const extra: Record<string, unknown> = {};
    let any = false;
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      const h = headers[col];
      if (!h) return;
      const v = cellValue(cell.value);
      if (v !== null && v !== "") any = true;
      if ("known" in h) raw[h.known] = v;
      else extra[h.extra] = v;
    });
    const key = String(raw[opts.keyColumn] ?? "");
    const isHelp = rowNumber === 2 && key.startsWith("Required");
    if (any && !isHelp && !key.startsWith("EXAMPLE-")) rows.push({ rowNumber, raw, extra });
  });
  return { rows, extraHeaders };
}
