import "server-only";
import ExcelJS from "exceljs";
import { FIXED_COLUMNS } from "@/lib/domain/nationalRows";
import type { ExamKind } from "@/lib/domain/nationalExams";
import { cellValue } from "./studentImport";

const EXAMPLE_SUBJECTS: Record<Exclude<ExamKind, "scholarship">, string[]> = {
  ol: ["Tamil", "Mathematics", "English", "Science", "History", "Islam", "Geography", "Commerce", "ICT"],
  al: ["Economics", "Business Studies", "Accounting"],
};

const HELP: Record<string, string> = {
  admissionNo: "Required — must already exist",
  year: "Exam year, e.g. 2024",
  indexNo: "Required",
  totalMarks: "0–200",
  district: "Needed for the cut-off",
  medium: "Tamil / Sinhala / English",
  attempt: "1 if blank",
  stream: "As in Settings › Streams",
  zScore: "From the official results",
  districtRank: "From the official results",
  islandRank: "From the official results",
  universityEligible: "Yes / No / blank",
  notes: "Optional",
};

export async function buildNationalTemplate(kind: ExamKind): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Results");
  const subjects = kind === "scholarship" ? [] : EXAMPLE_SUBJECTS[kind];
  const fixed = FIXED_COLUMNS[kind];
  ws.addRow([...fixed, ...subjects]);
  ws.addRow([...fixed.map((c) => HELP[c] ?? ""), ...subjects.map(() => (kind === "ol" ? "A B C S W, blank if not sat" : "A B C S F, blank if not sat"))]);
  const example: Record<ExamKind, (string | number)[]> = {
    scholarship: ["EXAMPLE-001", 2024, "5012345", 158, "Kandy", "Tamil"],
    ol: ["EXAMPLE-001", 2024, "3012345", 1, ...subjects.map((_, i) => "ABCSABCSA"[i])],
    al: ["EXAMPLE-001", 2024, "9012345", "Commerce", 1.2345, 25, 1200, "Yes", "", ...subjects.map((_, i) => "ABC"[i])],
  };
  ws.addRow(example[kind]);
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2E3192" } };
  ws.getRow(2).font = { italic: true, color: { argb: "FF64748B" } };
  ws.columns.forEach((c) => (c.width = 18));
  ws.views = [{ state: "frozen", ySplit: 2 }];
  const notes = wb.addWorksheet("Read me");
  notes.addRows([
    ["Row 1 is the column names. Do not rename the first columns."],
    ["Row 2 is help text and row 3 is an example. Delete both, then paste results from row 2."],
    kind === "scholarship"
      ? ["Pass or fail is worked out from the cut-off for the year, district and medium (Settings › Scholarship cut-offs)."]
      : ["Every column after the fixed ones is a subject. Add or remove subject columns freely; leave a cell blank when the subject was not sat."],
    kind === "al" ? ["Z-score, district rank and island rank are copied from the official results. They are never calculated here."] : ["Importing the same year and index number again replaces that result, so corrections can be re-imported."],
    ["Always run “Check only” first: the report lists every row with a problem."],
  ]);
  notes.getColumn(1).width = 120;
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export type RawRow = { rowNumber: number; raw: Record<string, unknown>; subjects: Record<string, unknown> };

/** Reads the first sheet: known columns by name, every other header becomes a subject. Skips help/example rows. */
export async function readNationalRows(buffer: Buffer, kind: ExamKind): Promise<RawRow[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const fixed = new Map(FIXED_COLUMNS[kind].map((c) => [c.toLowerCase(), c]));
  const headers: ({ fixed: string } | { subject: string } | null)[] = [];
  ws.getRow(1).eachCell({ includeEmpty: false }, (cell, col) => {
    const h = String(cellValue(cell.value) ?? "").trim();
    if (!h) return;
    const f = fixed.get(h.toLowerCase());
    headers[col] = f ? { fixed: f } : kind === "scholarship" ? null : { subject: h };
  });
  const out: RawRow[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const raw: Record<string, unknown> = {};
    const subjects: Record<string, unknown> = {};
    let any = false;
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      const h = headers[col];
      if (!h) return;
      const v = cellValue(cell.value);
      if (v !== null && v !== "") any = true;
      if ("fixed" in h) raw[h.fixed] = v;
      else subjects[h.subject] = v;
    });
    const adm = String(raw.admissionNo ?? "");
    if (any && !(rowNumber === 2 && adm.startsWith("Required")) && !adm.startsWith("EXAMPLE-")) out.push({ rowNumber, raw, subjects });
  });
  return out;
}

export async function buildTableXlsx(sheet: string, head: string[], rows: (string | number | null)[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheet.slice(0, 31));
  const h = ws.addRow(head);
  h.font = { bold: true, color: { argb: "FFFFFFFF" } };
  h.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2E3192" } }));
  rows.forEach((r) => ws.addRow(r));
  ws.columns.forEach((c) => (c.width = 16));
  ws.views = [{ state: "frozen", ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
