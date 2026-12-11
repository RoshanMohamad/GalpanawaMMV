import "server-only";
import { db } from "@/lib/db";
import { periodsFor, type PeriodRule } from "@/lib/domain/timetable";
import { currentYear } from "@/lib/registry/queries";

export async function resolveYear(raw: string | undefined) {
  const n = Number(raw);
  if (n >= 2010 && n <= 2040) {
    const y = await db.academicYear.findUnique({ where: { year: n } });
    if (y) return y;
  }
  return currentYear();
}

export const loadRules = (): Promise<PeriodRule[]> => db.periodConfig.findMany();

export async function loadClasses(yearId: string) {
  return db.class.findMany({ where: { academicYearId: yearId, deletedAt: null }, include: { grade: true, classTeacher: true }, orderBy: [{ grade: { level: "asc" } }, { name: "asc" }] });
}

export type ClassRow = Awaited<ReturnType<typeof loadClasses>>[number];
export const classLabel = (c: ClassRow) => `${c.grade.level}-${c.name}`;

export const loadSlots = (yearId: string, where: { classId?: string; staffId?: string } = {}) =>
  db.timetableSlot.findMany({ where: { academicYearId: yearId, ...where }, include: { subject: true, staff: true, class: { include: { grade: true } } } });

export const teachingStaff = () =>
  db.staff.findMany({ where: { deletedAt: null, exitDate: null, type: "TEACHING" }, orderBy: { fullName: "asc" } });

export const staffName = (s: { fullName: string; nameWithInitials: string | null }) => s.nameWithInitials ?? s.fullName;

/** Slots per week for the whole school year for a grade (days x periods). */
export async function totalSlotsFor(year: number, grade: number) {
  return periodsFor(await loadRules(), year, grade);
}
