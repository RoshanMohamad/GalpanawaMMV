import "server-only";
import ExcelJS from "exceljs";
import { STUDENT_IMPORT_COLUMNS } from "@/lib/domain/importRows";

const HELP: Record<string, string> = {
  admissionNo: "Required, unique",
  fullName: "Required",
  nameWithInitials: "Defaults to full name",
  gender: "Male or Female",
  dob: "DD/MM/YYYY",
  admissionDate: "DD/MM/YYYY",
  nic: "Optional",
  religion: "Optional",
  address: "Optional",
  year: "School year, e.g. 2018",
  grade: "1–13",
  class: "A, B, Arts…",
  medium: "Tamil / Sinhala / English",
  guardianName: "Optional",
  guardianRelationship: "Father, Mother…",
  guardianPhone: "Optional",
  leavingDate: "Only if the student left",
  leavingReason: "Only if the student left",
};

/** Blank template with a fake example row, so clerks can see the expected format. */
export async function buildStudentTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Students");
  ws.addRow([...STUDENT_IMPORT_COLUMNS]);
  ws.addRow(STUDENT_IMPORT_COLUMNS.map((c) => HELP[c]));
  ws.addRow([
    "EXAMPLE-001", "Mohamed Rizwan Fathima Rizna", "M. R. F. Rizna", "Female", "12/03/2008", "07/01/2013",
    "", "Islam", "Galpanawa", 2018, 6, "A", "Tamil", "M. Rizwan", "Father", "0771234567", "", "",
  ]);
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2E3192" } };
  ws.getRow(2).font = { italic: true, color: { argb: "FF64748B" } };
  ws.columns.forEach((col) => (col.width = 20));
  ws.views = [{ state: "frozen", ySplit: 2 }];
  const notes = wb.addWorksheet("Read me");
  notes.addRows([
    ["Row 1 is the column names — do not change them."],
    ["Row 2 is help text and row 3 is an example. Delete both, then paste your students from row 2."],
    ["Dates: DD/MM/YYYY. NIC is optional. Year + grade + class place the student in that year's class (created if missing)."],
    ["Always run “Check only” first: the report lists every row with a problem."],
  ]);
  notes.getColumn(1).width = 110;
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Flatten an ExcelJS cell value (rich text, formula result, hyperlink) to a plain value. */
export function cellValue(v: ExcelJS.CellValue): unknown {
  if (v == null) return null;
  if (v instanceof Date || typeof v === "string" || typeof v === "number") return v;
  if (typeof v === "boolean") return String(v);
  if ("richText" in v) return v.richText.map((r) => r.text).join("");
  if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
  if ("text" in v) return String(v.text);
  return null;
}

/** Read the first sheet into row objects keyed by header name (case-insensitive). Skips help/example rows. */
export async function readRows(buffer: Buffer): Promise<{ rowNumber: number; raw: Record<string, unknown> }[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const known = new Map<string, string>(STUDENT_IMPORT_COLUMNS.map((c) => [c.toLowerCase(), c]));
  const headers: (string | null)[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col] = known.get(String(cellValue(cell.value) ?? "").trim().toLowerCase()) ?? null;
  });
  const out: { rowNumber: number; raw: Record<string, unknown> }[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const raw: Record<string, unknown> = {};
    let any = false;
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      const key = headers[col];
      if (!key) return;
      const v = cellValue(cell.value);
      if (v !== null && v !== "") any = true;
      raw[key] = v;
    });
    const adm = String(raw.admissionNo ?? "");
    const isHelp = rowNumber === 2 && adm.startsWith("Required");
    const isExample = adm.startsWith("EXAMPLE-");
    if (any && !isHelp && !isExample) out.push({ rowNumber, raw });
  });
  return out;
}
