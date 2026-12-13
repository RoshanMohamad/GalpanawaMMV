import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import type { ClassPeriod } from "@/lib/attendance/queries";
import { AttendanceRegisterPdf } from "@/lib/reports/pdf/AttendanceRegister";

const days = Array.from({ length: 22 }, (_, i) => `2026-03-${String(i + 2).padStart(2, "0")}`);
const summary = { schoolDays: 21, present: 19, late: 1, absent: 1, percent: 95.2 };
const data = {
  cls: { id: "c", label: "11-A", year: 2026 },
  from: days[0],
  to: days[21],
  schoolDays: days,
  markedDays: days.slice(0, 21),
  notMarked: [days[21]],
  students: Array.from({ length: 45 }, (_, i) => ({ enrolmentId: `e${i}`, studentId: `s${i}`, admissionNo: `A-${i}`, fullName: `Student Number ${i} With A Long Name`, summary, byDay: new Map([[days[3], "ABSENT" as const], [days[5], "LATE" as const]]) })),
  overall: { ...summary, students: 45 },
  lateCountsAsPresent: true,
  overrides: new Map(),
} as unknown as ClassPeriod;

describe("attendance register PDF", () => {
  it("renders a landscape A4 register for a 45-student class", async () => {
    const pdf = await renderToBuffer(<AttendanceRegisterPdf data={data} label="March 2026" />);
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    const pages = (pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;
    expect(pages).toBeGreaterThanOrEqual(1);
    expect(pages).toBeLessThanOrEqual(3);
  }, 30_000); // PDF rendering takes several seconds on the low-memory dev machine
});
