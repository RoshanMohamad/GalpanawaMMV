import ExcelJS from "exceljs";
import { DAY_NAMES } from "@/lib/domain/timetable";
import type { TimetablePrint } from "@/lib/timetable/print";

const SCHOOL = "Galpanawa Muslim Maha Vidyalaya";
const NAVY = "FF2E3192";
const SKY = "FFBEE7FA";
const thin = { style: "thin" as const, color: { argb: "FFCBD5E1" } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

/** Teacher / class timetable: periods down, days across. Master: classes down, day × period across. */
export async function buildTimetableXlsx(t: TimetablePrint): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(t.kind === "master" ? "Master" : "Timetable", { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.addRow([`${SCHOOL} — ${t.title}`]).font = { bold: true, size: 13, color: { argb: NAVY } };
  ws.addRow([`Year ${t.subtitle}`]);
  ws.addRow([]);

  if (t.kind === "grid") {
    const head = ws.addRow(["Period", ...Array.from({ length: t.days }, (_, d) => DAY_NAMES[d + 1])]);
    styleHead(head);
    for (let p = 1; p <= t.periods; p++) {
      const row = ws.addRow([p, ...Array.from({ length: t.days }, (_, d) => {
        const c = t.cells[`${d + 1}-${p}`];
        return c ? (c.b ? `${c.a}\n${c.b}` : c.a) : "";
      })]);
      row.height = 32;
      row.eachCell((cell, col) => {
        cell.border = border;
        cell.alignment = { wrapText: true, vertical: "middle", horizontal: col === 1 ? "center" : "left" };
      });
      row.getCell(1).font = { bold: true };
    }
    ws.getColumn(1).width = 8;
    for (let d = 0; d < t.days; d++) ws.getColumn(d + 2).width = 26;
    if (t.note) {
      ws.addRow([]);
      ws.addRow([t.note]).font = { italic: true };
    }
    ws.views = [{ state: "frozen", xSplit: 1, ySplit: 4 }];
  } else {
    const dayRow = ws.addRow(["Class", ...Array.from({ length: t.days }, (_, d) => [DAY_NAMES[d + 1], ...Array(t.periods - 1).fill("")]).flat()]);
    const periodRow = ws.addRow(["", ...Array.from({ length: t.days }, () => Array.from({ length: t.periods }, (_, p) => p + 1)).flat()]);
    for (let d = 0; d < t.days; d++) ws.mergeCells(dayRow.number, 2 + d * t.periods, dayRow.number, 1 + (d + 1) * t.periods);
    ws.mergeCells(dayRow.number, 1, periodRow.number, 1);
    styleHead(dayRow);
    styleHead(periodRow);
    for (const r of t.rows) {
      const row = ws.addRow([r.label, ...Array.from({ length: t.days }, (_, d) => Array.from({ length: t.periods }, (_, p) => r.cells[`${d + 1}-${p + 1}`] ?? "")).flat()]);
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        cell.border = border;
        cell.alignment = { horizontal: "center" };
        if (col === 1) cell.font = { bold: true };
      });
    }
    ws.getColumn(1).width = 10;
    for (let i = 0; i < t.days * t.periods; i++) ws.getColumn(i + 2).width = 7;
    ws.views = [{ state: "frozen", xSplit: 1, ySplit: 5 }];
  }
  ws.addRow([]);
  ws.addRow([`Generated ${new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Colombo" })}`]).font = { size: 9, color: { argb: "FF64748B" } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function styleHead(row: ExcelJS.Row) {
  row.eachCell({ includeEmpty: true }, (cell) => {
    cell.font = { bold: true, color: { argb: NAVY } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SKY } };
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.border = border;
  });
}
