import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { parseStudentRow } from "@/lib/domain/importRows";
import { buildStudentTemplate, readRows } from "@/lib/reports/excel/studentImport";

describe("student Excel template round trip", () => {
  it("template's help and example rows are ignored on import", async () => {
    expect(await readRows(await buildStudentTemplate())).toEqual([]);
  });

  it("reads real cells (dates, numbers, text) and validates them", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await buildStudentTemplate()) as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0];
    ws.spliceRows(2, 2); // drop help + example
    ws.addRow(["2019/044", "Ahamed Nilam Sulaiha", "A. N. Sulaiha", "female", new Date(Date.UTC(2009, 5, 1)), "07/01/2015", "", "", "", 2019, 5, "b"]);
    ws.addRow(["", "No admission number", "", "male", "bad", "", "", "", "", "", "", ""]);
    const rows = await readRows(Buffer.from(await wb.xlsx.writeBuffer()));
    expect(rows).toHaveLength(2);
    const ok = parseStudentRow(rows[0].raw);
    expect(ok.ok && ok.value.enrolment).toEqual({ year: 2019, grade: 5, className: "B", medium: "TAMIL" });
    expect(parseStudentRow(rows[1].raw).ok).toBe(false);
  });
});
