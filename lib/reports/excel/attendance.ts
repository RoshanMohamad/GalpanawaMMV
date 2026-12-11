import ExcelJS from "exceljs";
import type { ClassPeriod } from "@/lib/attendance/queries";
import { dayLabel, registerCell } from "@/lib/domain/attendanceRegister";

export async function buildAttendanceXlsx(data: ClassPeriod, label: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Attendance");
  ws.addRow([`Galpanawa MMV — Attendance ${data.cls.label} — ${label}`]).font = { bold: true, size: 13 };
  ws.addRow([`School days with a register: ${data.markedDays.length} of ${data.schoolDays.length}`]);
  ws.addRow([]);
  const head = ws.addRow(["#", "Admission no", "Student", "School days", "Present", "Late", "Absent", "Attendance %"]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2E3192" } }));
  data.students.forEach((s, i) => ws.addRow([i + 1, s.admissionNo, s.fullName, s.summary.schoolDays, s.summary.present, s.summary.late, s.summary.absent, s.summary.percent ?? ""]));
  ws.addRow(["", "", "Class", data.overall.schoolDays, "", data.overall.late, data.overall.absent, data.overall.percent ?? ""]).font = { bold: true };
  [5, 16, 36, 12, 10, 8, 8, 14].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Monthly register grid: students down, school days across. Blank = no register submitted that day. */
export async function buildRegisterXlsx(data: ClassPeriod, label: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Register");
  ws.addRow([`Galpanawa MMV — Attendance register ${data.cls.label} — ${label}`]).font = { bold: true, size: 13 };
  ws.addRow(["P present · L late · A absent · blank = register not submitted"]);
  ws.addRow([]);
  const marked = new Set(data.markedDays);
  const head = ws.addRow(["#", "Admission no", "Student", ...data.schoolDays.map(dayLabel), "Absent", "Late"]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2E3192" } }));
  data.students.forEach((s, i) => ws.addRow([i + 1, s.admissionNo, s.fullName, ...data.schoolDays.map((d) => registerCell(d, marked, s.byDay)), s.summary.absent, s.summary.late]));
  [5, 14, 34].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  for (let i = 0; i < data.schoolDays.length + 2; i++) ws.getColumn(i + 4).width = 5;
  return Buffer.from(await wb.xlsx.writeBuffer());
}
