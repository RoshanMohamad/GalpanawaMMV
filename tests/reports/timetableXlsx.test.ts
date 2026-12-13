import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { buildTimetableXlsx } from "@/lib/reports/excel/timetable";

async function load(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  return wb.worksheets[0];
}

describe("timetable Excel", () => {
  it("lays out a teacher timetable as periods × days", async () => {
    const ws = await load(
      await buildTimetableXlsx({
        kind: "grid",
        title: "Teacher timetable - A. Nazeer",
        subtitle: "2026",
        days: 5,
        periods: 8,
        cells: { "1-1": { a: "11-A", b: "Mathematics" }, "5-8": { a: "10-B" } },
        note: "Periods per week: 28. Free/relief periods: 12 of 40.",
        filename: "t",
      }),
    );
    expect(ws.getCell("A1").value).toContain("Teacher timetable - A. Nazeer");
    expect(ws.getRow(4).values).toEqual([undefined, "Period", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
    expect(ws.getCell("B5").value).toBe("11-A\nMathematics");
    expect(ws.getCell("F12").value).toBe("10-B");
    expect(ws.getCell("A14").value).toBe("Periods per week: 28. Free/relief periods: 12 of 40.");
  });

  it("lays out the master timetable as classes × (day, period)", async () => {
    const ws = await load(
      await buildTimetableXlsx({
        kind: "master",
        title: "Master timetable",
        subtitle: "2026",
        days: 5,
        periods: 8,
        rows: [
          { label: "6-A", cells: { "1-1": "MATH", "2-3": "TAM" } },
          { label: "6-B", cells: {} },
        ],
        filename: "m",
      }),
    );
    expect(ws.getCell("B4").value).toBe("Monday");
    expect(ws.getCell("J4").value).toBe("Tuesday");
    expect(ws.getCell("L5").value).toBe(3);
    expect(ws.getCell("A6").value).toBe("6-A");
    expect(ws.getCell("B6").value).toBe("MATH");
    expect(ws.getCell("L6").value).toBe("TAM");
    expect(ws.getCell("A7").value).toBe("6-B");
  });
});
