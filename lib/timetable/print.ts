import "server-only";
import { db } from "@/lib/db";
import { periodsFor } from "@/lib/domain/timetable";
import { classLabel, loadClasses, loadRules, loadSlots, resolveYear, staffName } from "./queries";

export type GridCell = { a: string; b?: string };
export type TimetablePrint =
  | { kind: "grid"; title: string; subtitle: string; days: number; periods: number; cells: Record<string, GridCell>; note?: string; filename: string }
  | { kind: "master"; title: string; subtitle: string; days: number; periods: number; rows: { label: string; cells: Record<string, string> }[]; filename: string };

/**
 * Data for the teacher (R-07), class (R-08) and master (R-09) timetable printouts.
 * Shared by the PDF and Excel routes so both always show the same thing. Returns null when not found.
 */
export async function loadTimetablePrint(kind: string, params: URLSearchParams): Promise<TimetablePrint | null> {
  const year = await resolveYear(params.get("year") ?? undefined);
  if (!year) return null;
  const rules = await loadRules();
  const id = params.get("id") ?? "";

  if (kind === "class") {
    const cls = (await loadClasses(year.id)).find((c) => c.id === id);
    if (!cls) return null;
    const { days, periods } = periodsFor(rules, year.year, cls.grade.level);
    const slots = await loadSlots(year.id, { classId: id });
    const cells: Record<string, GridCell> = {};
    for (const s of slots) cells[`${s.day}-${s.period}`] = { a: s.subject.name, b: `${staffName(s.staff)}${s.room ? ` / ${s.room}` : ""}` };
    return {
      kind: "grid",
      title: `Class timetable ${classLabel(cls)}`,
      subtitle: `${year.year}`,
      days,
      periods,
      cells,
      note: cls.classTeacher ? `Class teacher: ${cls.classTeacher.fullName}` : undefined,
      filename: `timetable-${classLabel(cls)}-${year.year}`,
    };
  }
  if (kind === "teacher") {
    const staff = await db.staff.findFirst({ where: { id, deletedAt: null } });
    if (!staff) return null;
    const slots = await loadSlots(year.id, { staffId: id });
    const days = 5;
    const periods = Math.max(8, ...slots.map((s) => s.period));
    const cells: Record<string, GridCell> = {};
    for (const s of slots) cells[`${s.day}-${s.period}`] = { a: `${s.class.grade.level}-${s.class.name}`, b: `${s.subject.name}${s.room ? ` / ${s.room}` : ""}` };
    const assigned = await db.teachingAssignment.aggregate({ _sum: { periodsPerWeek: true }, where: { academicYearId: year.id, staffId: id } });
    const total = days * periods;
    const load = assigned._sum.periodsPerWeek ?? 0;
    return {
      kind: "grid",
      title: `Teacher timetable - ${staff.fullName}`,
      subtitle: `${year.year}`,
      days,
      periods,
      cells,
      note: `Periods per week: ${load}. Free/relief periods: ${Math.max(total - load, 0)} of ${total}.`,
      filename: `timetable-${staff.staffNo}-${year.year}`,
    };
  }
  if (kind === "master") {
    const classes = await loadClasses(year.id);
    const slots = await loadSlots(year.id);
    const days = 5;
    const periods = Math.max(8, ...classes.map((c) => periodsFor(rules, year.year, c.grade.level).periods));
    const rows = classes.map((c) => ({ label: classLabel(c), cells: Object.fromEntries(slots.filter((s) => s.classId === c.id).map((s) => [`${s.day}-${s.period}`, s.subject.code])) }));
    return { kind: "master", title: "Master timetable", subtitle: `${year.year}`, days, periods, rows, filename: `master-timetable-${year.year}` };
  }
  return null;
}

/** Safe for a Content-Disposition filename. */
export const safeFilename = (s: string) => s.replace(/[^\w.-]/g, "_");
