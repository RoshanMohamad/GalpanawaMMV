import "server-only";
import ExcelJS from "exceljs";
import type { ClassTerm } from "@/lib/exams/sheet";

/** Class mark sheet as Excel: marks, total, average, rank, then class averages and grade counts. */
export async function buildMarkSheetXlsx(d: ClassTerm): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(`${d.cls.label} T${d.term.number}`.slice(0, 31));
  ws.addRow([`Galpanawa Muslim Maha Vidyalaya — Term ${d.term.number} Mark Sheet — Class ${d.cls.label} (${d.cls.year})`]).font = { bold: true, size: 13 };
  ws.addRow([]);
  const head = ws.addRow(["Rank", "Admission no", "Name", ...d.subjects.map((s) => s.name), "Total", "Average"]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2E3192" } };
  for (const id of d.sheet.order) {
    const r = d.sheet.results.get(id)!;
    const s = d.students.find((x) => x.enrolmentId === id)!;
    ws.addRow([
      r.rank ?? "",
      s.admissionNo,
      s.fullName,
      ...d.subjects.map((sub) => {
        const c = d.cells[id]?.[sub.id];
        return !s.subjectIds.includes(sub.id) ? "–" : !c ? "" : c.absent ? "AB" : c.mark;
      }),
      r.entered ? r.total : "",
      r.average ?? "",
    ]);
  }
  ws.addRow([]);
  const avg = ws.addRow(["", "", "Class average", ...d.subjects.map((s) => d.sheet.subjects[s.id].average ?? "")]);
  avg.font = { bold: true };
  ws.addRow([]);
  ws.addRow(["", "", "Grade counts", ...d.subjects.map(() => "")]).font = { bold: true };
  for (const g of d.sheet.grades) ws.addRow(["", "", `Grade ${g}`, ...d.subjects.map((s) => d.sheet.subjects[s.id].counts[g] ?? 0)]);
  ws.addRow(["", "", "Pass rate %", ...d.subjects.map((s) => (d.sheet.subjects[s.id].sat ? d.sheet.subjects[s.id].passRate : ""))]);
  ws.getColumn(3).width = 34;
  ws.getColumn(2).width = 16;
  d.subjects.forEach((_, i) => (ws.getColumn(4 + i).width = 12));
  ws.views = [{ state: "frozen", xSplit: 3, ySplit: 3 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
