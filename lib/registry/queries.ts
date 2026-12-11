import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

export type ClassOption = { id: string; label: string; year: number; medium: string };

/** Classes for pickers: "11-A". Optionally one year only; newest year first. */
export async function listClassOptions(where: Prisma.ClassWhereInput = {}): Promise<ClassOption[]> {
  const rows = await db.class.findMany({
    where: { deletedAt: null, ...where },
    include: { grade: true, academicYear: true },
    orderBy: [{ academicYear: { year: "desc" } }, { grade: { level: "asc" } }, { name: "asc" }],
  });
  return rows.map((c) => ({ id: c.id, label: `${c.grade.level}-${c.name}`, year: c.academicYear.year, medium: c.medium }));
}

export async function listYears() {
  return db.academicYear.findMany({ orderBy: { year: "desc" } });
}

export async function currentYear() {
  return (await db.academicYear.findFirst({ where: { isCurrent: true } })) ?? (await db.academicYear.findFirst({ orderBy: { year: "desc" } }));
}

export async function listTeachingStaff() {
  return db.staff.findMany({
    where: { deletedAt: null, exitDate: null, type: "TEACHING" },
    select: { id: true, fullName: true, nameWithInitials: true },
    orderBy: { fullName: "asc" },
  });
}
