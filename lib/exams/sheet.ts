import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/current-user";
import { scaleForYear, type GradeBand } from "@/lib/domain/grading";
import { buildSheet, type Cell, type SheetResult } from "@/lib/domain/termSheet";
import { classScope } from "@/lib/registry/scope";

export type SheetSubject = { id: string; code: string; name: string };
export type SheetPerson = { enrolmentId: string; studentId: string; admissionNo: string; fullName: string; nameWithInitials: string; subjectIds: string[] };

export type ClassTerm = {
  cls: { id: string; label: string; year: number; level: number; name: string; medium: string; yearId: string };
  term: { number: 1 | 2 | 3; locked: boolean; lockedAt: Date | null };
  subjects: SheetSubject[];
  students: SheetPerson[];
  /** enrolmentId → subjectId → entered cell. */
  cells: Record<string, Record<string, Cell>>;
  scale: GradeBand[];
  sheet: SheetResult;
};

export type SheetAccess = { user: CurrentUser; classId: string; termNumber: number };

/**
 * Everything one class sheet needs, computed on the server so screens, PDFs and Excel files always agree (CLAUDE.md §12).
 * Class Teachers only get their own classes (classScope); other roles get any class.
 */
export async function loadClassTerm({ user, classId, termNumber }: SheetAccess): Promise<ClassTerm | null> {
  if (![1, 2, 3].includes(termNumber)) return null;
  const cls = await db.class.findFirst({ where: { id: classId, deletedAt: null, ...classScope(user) }, include: { grade: true, academicYear: true } });
  if (!cls) return null;

  const [term, enrolments, subjectRows, scaleRows] = await Promise.all([
    db.term.findUnique({ where: { academicYearId_number: { academicYearId: cls.academicYearId, number: termNumber } } }),
    db.enrolment.findMany({
      where: { classId, student: { deletedAt: null } },
      include: { student: true, subjects: true },
      orderBy: { student: { fullName: "asc" } },
    }),
    db.subject.findMany({ where: { deletedAt: null, gradeFrom: { lte: cls.grade.level }, gradeTo: { gte: cls.grade.level } }, orderBy: [{ isOptional: "asc" }, { name: "asc" }] }),
    db.gradeScale.findMany(),
  ]);

  const chosen = new Set(enrolments.flatMap((e) => e.subjects.map((s) => s.subjectId)));
  const subjects = subjectRows.filter((s) => !s.isOptional || chosen.has(s.id)).map((s) => ({ id: s.id, code: s.code, name: s.name }));
  const students: SheetPerson[] = enrolments.map((e) => {
    const optionalChosen = new Set(e.subjects.map((s) => s.subjectId));
    return {
      enrolmentId: e.id,
      studentId: e.studentId,
      admissionNo: e.student.admissionNo,
      fullName: e.student.fullName,
      nameWithInitials: e.student.nameWithInitials,
      subjectIds: subjectRows.filter((s) => !s.isOptional || optionalChosen.has(s.id)).map((s) => s.id),
    };
  });

  const marks = term
    ? await db.examMark.findMany({ where: { termId: term.id, enrolmentId: { in: enrolments.map((e) => e.id) } }, select: { enrolmentId: true, subjectId: true, mark: true, isAbsent: true } })
    : [];
  const cells: ClassTerm["cells"] = {};
  for (const m of marks) (cells[m.enrolmentId] ??= {})[m.subjectId] = { mark: m.isAbsent || m.mark === null ? null : Number(m.mark), absent: m.isAbsent };

  const scale = scaleForYear(scaleRows, cls.academicYear.year);
  const sheet = buildSheet(
    students.map((s) => ({ id: s.enrolmentId, subjectIds: s.subjectIds, cells: cells[s.enrolmentId] ?? {} })),
    subjects.map((s) => s.id),
    scale,
  );

  return {
    cls: { id: cls.id, label: `${cls.grade.level}-${cls.name}`, year: cls.academicYear.year, level: cls.grade.level, name: cls.name, medium: cls.medium, yearId: cls.academicYearId },
    term: { number: termNumber as 1 | 2 | 3, locked: !!term?.marksLockedAt, lockedAt: term?.marksLockedAt ?? null },
    subjects,
    students,
    cells,
    scale,
    sheet,
  };
}

/** What the grid shows for a cell: "", "AB" or the mark. */
export function cellText(c: Cell | undefined): string {
  if (!c) return "";
  return c.absent ? "AB" : String(c.mark ?? "");
}
