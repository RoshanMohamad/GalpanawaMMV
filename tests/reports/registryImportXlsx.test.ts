import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildMarksTemplate, buildStaffTemplate, MARKS_IGNORED_COLUMNS, readSheet } from "@/lib/reports/excel/registryImport";
import { STAFF_IMPORT_COLUMNS, parseStaffRow } from "@/lib/domain/staffImportRows";
import { MARKS_FIXED_COLUMNS, parseMarksRow } from "@/lib/domain/marksImportRows";

async function edit(buf: Buffer, change: (ws: ExcelJS.Worksheet) => void): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  change(wb.worksheets[0]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("staff import template", () => {
  it("skips help and example rows and reads a filled row", async () => {
    const filled = await edit(await buildStaffTemplate(), (ws) => {
      ws.addRow(["T-001", "Mohamed Ismail Fathima", "", "199012345678", "Female", "Teaching", new Date(Date.UTC(1990, 4, 4)), "", "", "01/03/2015", "01/03/2015"]);
    });
    const { rows } = await readSheet(filled, { columns: STAFF_IMPORT_COLUMNS, keyColumn: "staffNo" });
    expect(rows).toHaveLength(1);
    expect(rows[0].rowNumber).toBe(4);
    const r = parseStaffRow(rows[0].raw);
    expect(r.ok && r.value.dob?.toISOString()).toBe("1990-05-04T00:00:00.000Z");
  });
});

describe("marks import template", () => {
  it("prefills a class and reads subject columns, ignoring studentName", async () => {
    const tpl = await buildMarksTemplate({
      subjects: [{ code: "MATH", name: "Mathematics" }, { code: "TAM", name: "Tamil" }],
      prefill: { year: 2019, term: 2, students: [{ admissionNo: "2015/010", name: "A. Rizna" }, { admissionNo: "2015/011", name: "M. Fazil" }] },
    });
    const filled = await edit(tpl, (ws) => {
      ws.getCell("E3").value = 72;
      ws.getCell("F3").value = "AB";
    });
    const { rows, extraHeaders } = await readSheet(filled, { columns: MARKS_FIXED_COLUMNS, keyColumn: "admissionNo", extras: true, ignore: MARKS_IGNORED_COLUMNS });
    expect(extraHeaders).toEqual(["MATH", "TAM"]);
    expect(rows.map((r) => r.raw.admissionNo)).toEqual(["2015/010", "2015/011"]);
    const first = parseMarksRow(rows[0].raw, rows[0].extra);
    expect(first.ok && first.value).toEqual({ admissionNo: "2015/010", year: 2019, term: 2, marks: [{ header: "MATH", mark: 72, absent: false }, { header: "TAM", mark: null, absent: true }] });
    const second = parseMarksRow(rows[1].raw, rows[1].extra);
    expect(second.ok && second.value.marks).toEqual([]);
  });
});
