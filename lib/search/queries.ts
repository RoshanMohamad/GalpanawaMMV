import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { CurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { classifyQuery } from "@/lib/domain/searchQuery";
import { studentScope } from "@/lib/registry/scope";

export const SEARCH_PAGE_SIZE = 25;

export type StudentHit = {
  id: string;
  admissionNo: string;
  fullName: string;
  nameWithInitials: string;
  nic: string | null;
  leftSchool: boolean;
  /** Class in the searched year (or the latest year the student was enrolled), e.g. "11-A (2018)". */
  classLabel: string | null;
};

const studentInclude = (year: number | null) =>
  ({
    enrolments: {
      where: year ? { academicYear: { year } } : {},
      orderBy: { academicYear: { year: "desc" } },
      take: 1,
      include: { class: { include: { grade: true } }, academicYear: true },
    },
  }) satisfies Prisma.StudentInclude;

type StudentRow = Prisma.StudentGetPayload<{ include: ReturnType<typeof studentInclude> }>;

function toHit(s: StudentRow): StudentHit {
  const e = s.enrolments[0];
  return {
    id: s.id,
    admissionNo: s.admissionNo,
    fullName: s.fullName,
    nameWithInitials: s.nameWithInitials,
    nic: s.nic,
    leftSchool: !!s.leavingDate,
    classLabel: e ? `${e.class.grade.level}-${e.class.name} (${e.academicYear.year})` : null,
  };
}

/** Name words are ANDed ("rizna fathima"); each word may hit the full name or the initials form. */
function textFilter(q: string): Prisma.StudentWhereInput | null {
  const info = classifyQuery(q);
  if (info.kind === "empty") return null;
  const nameAll: Prisma.StudentWhereInput = {
    AND: info.words.map((w) => ({ OR: [{ fullName: { contains: w, mode: "insensitive" } }, { nameWithInitials: { contains: w, mode: "insensitive" } }] })),
  };
  return {
    OR: [nameAll, { admissionNo: { contains: info.text, mode: "insensitive" } }, ...(info.nic ? [{ nicNormalized: { contains: info.nic } }] : [])],
  };
}

export type StudentSearch = { q?: string; year?: number | null; classId?: string; includeLeft?: boolean; page?: number; limit?: number };

/** R-25–R-28: students by admission no, NIC, partial name, year and class. Exact admission/NIC matches come first. */
export async function searchStudents(user: CurrentUser, s: StudentSearch): Promise<{ hits: StudentHit[]; total: number }> {
  const and: Prisma.StudentWhereInput[] = [{ deletedAt: null }, studentScope(user)];
  const text = s.q ? textFilter(s.q) : null;
  if (text) and.push(text);
  if (s.year || s.classId) and.push({ enrolments: { some: { ...(s.year ? { academicYear: { year: s.year } } : {}), ...(s.classId ? { classId: s.classId } : {}) } } });
  if (!s.includeLeft && !s.year && !s.classId) and.push({ leavingDate: null });
  const where: Prisma.StudentWhereInput = { AND: and };
  const limit = s.limit ?? SEARCH_PAGE_SIZE;
  const page = Math.max(1, s.page ?? 1);

  const info = classifyQuery(s.q ?? "");
  const exactIds =
    info.kind !== "empty" && page === 1
      ? (await db.student.findMany({ where: { AND: [where, { OR: [{ admissionNo: { equals: info.text, mode: "insensitive" } }, { nicNormalized: info.nic }] }] }, select: { id: true }, take: 5 })).map((x) => x.id)
      : [];

  const [rows, total] = await Promise.all([
    db.student.findMany({
      where: exactIds.length ? { AND: [where, { id: { notIn: exactIds } }] } : where,
      orderBy: [{ fullName: "asc" }, { admissionNo: "asc" }],
      skip: (page - 1) * limit,
      take: limit - exactIds.length,
      include: studentInclude(s.year ?? null),
    }),
    db.student.count({ where }),
  ]);
  const exact = exactIds.length ? await db.student.findMany({ where: { id: { in: exactIds } }, include: studentInclude(s.year ?? null) }) : [];
  return { hits: [...exact, ...rows].map(toHit), total };
}

export type StaffHit = { id: string; staffNo: string; fullName: string; type: string; serviceGrade: string | null; exited: boolean };

/** R-26/R-27 for staff: name, staff number or NIC. Only roles with staff.view get results. */
export async function searchStaff(user: CurrentUser, q: string, limit = 10): Promise<StaffHit[]> {
  if (!can(user.role, "staff.view")) return [];
  const info = classifyQuery(q);
  if (info.kind === "empty") return [];
  const rows = await db.staff.findMany({
    where: {
      deletedAt: null,
      OR: [
        { AND: info.words.map((w) => ({ OR: [{ fullName: { contains: w, mode: "insensitive" as const } }, { nameWithInitials: { contains: w, mode: "insensitive" as const } }] })) },
        { staffNo: { contains: info.text, mode: "insensitive" } },
        { nicNormalized: { contains: info.nic } },
      ],
    },
    orderBy: { fullName: "asc" },
    take: limit,
  });
  return rows.map((s) => ({ id: s.id, staffNo: s.staffNo, fullName: s.fullName, type: s.type, serviceGrade: s.serviceGrade, exited: !!s.exitDate }));
}

export type IndexHit = { kind: "Scholarship" | "O/L" | "A/L"; year: number; indexNo: string; studentId: string; studentName: string; admissionNo: string };

/** R-25: national exam index number → the student. Class Teachers only see their own students. */
export async function searchIndexNumber(user: CurrentUser, q: string, limit = 15): Promise<IndexHit[]> {
  const text = q.trim();
  if (text.length < 4 || !can(user.role, "nationalExams.view")) return [];
  const where = { indexNo: { startsWith: text }, student: { AND: [{ deletedAt: null }, studentScope(user)] } };
  const include = { student: { select: { id: true, fullName: true, admissionNo: true } } };
  const [sch, ol, al] = await Promise.all([
    db.scholarshipResult.findMany({ where, include, orderBy: { year: "desc" }, take: limit }),
    db.oLResult.findMany({ where, include, orderBy: { year: "desc" }, take: limit }),
    db.aLResult.findMany({ where, include, orderBy: { year: "desc" }, take: limit }),
  ]);
  const hit = (kind: IndexHit["kind"], r: { year: number; indexNo: string; student: { id: string; fullName: string; admissionNo: string } }): IndexHit => ({
    kind, year: r.year, indexNo: r.indexNo, studentId: r.student.id, studentName: r.student.fullName, admissionNo: r.student.admissionNo,
  });
  return [...sch.map((r) => hit("Scholarship", r)), ...ol.map((r) => hit("O/L", r)), ...al.map((r) => hit("A/L", r))].slice(0, limit);
}

// ───────────── R-29: by subject ─────────────

export type SubjectTeacher = { id: string; fullName: string; staffNo: string; via: string };
export type SubjectStudent = { studentId: string; studentName: string; admissionNo: string; source: string; year: number };

/** Teachers who are qualified in, or assigned to, a subject. Staff-only data. */
export async function teachersForSubject(user: CurrentUser, subject: string): Promise<SubjectTeacher[]> {
  const name = subject.trim();
  if (!name || !can(user.role, "staff.view")) return [];
  const [qualified, assigned] = await Promise.all([
    db.qualification.findMany({ where: { deletedAt: null, title: { contains: name, mode: "insensitive" }, staff: { deletedAt: null, exitDate: null } }, include: { staff: true }, take: 100 }),
    db.teachingAssignment.findMany({ where: { subject: { name: { contains: name, mode: "insensitive" } }, staff: { deletedAt: null, exitDate: null } }, include: { staff: true, subject: true, academicYear: true }, orderBy: { academicYear: { year: "desc" } }, take: 300 }),
  ]);
  const out = new Map<string, SubjectTeacher>();
  for (const q of qualified) out.set(q.staffId, { id: q.staffId, fullName: q.staff.fullName, staffNo: q.staff.staffNo, via: `Qualified: ${q.title}` });
  for (const a of assigned) {
    const prev = out.get(a.staffId);
    const via = `Teaches ${a.subject.name} (${a.academicYear.year})`;
    if (prev?.via.includes("Teaches")) continue; // one assignment line per teacher is enough
    out.set(a.staffId, { id: a.staffId, fullName: a.staff.fullName, staffNo: a.staff.staffNo, via: prev ? `${prev.via}; ${via}` : via });
  }
  return [...out.values()].sort((a, b) => a.fullName.localeCompare(b.fullName)).slice(0, 100);
}

/** Students who got an 'A' in a subject: O/L and A/L results, and term-exam marks at or above that year's A band. */
export async function studentsWithAInSubject(user: CurrentUser, subject: string, year?: number | null): Promise<SubjectStudent[]> {
  const name = subject.trim();
  if (!name) return [];
  const scope = { AND: [{ deletedAt: null }, studentScope(user)] } satisfies Prisma.StudentWhereInput;
  const sel = { select: { id: true, fullName: true, admissionNo: true } };
  const sub = { contains: name, mode: "insensitive" as const };
  const nat = can(user.role, "nationalExams.view");
  const [ol, al, marks, scales] = await Promise.all([
    nat ? db.oLSubjectGrade.findMany({ where: { grade: "A", subject: sub, olResult: { ...(year ? { year } : {}), student: scope } }, include: { olResult: { include: { student: sel } } }, take: 200 }) : [],
    nat ? db.aLSubjectGrade.findMany({ where: { grade: "A", subject: sub, alResult: { ...(year ? { year } : {}), student: scope } }, include: { alResult: { include: { student: sel } } }, take: 200 }) : [],
    db.examMark.findMany({ where: { isAbsent: false, mark: { gte: 1 }, subject: { name: sub }, ...(year ? { term: { academicYear: { year } } } : {}), enrolment: { student: scope } }, include: { term: { include: { academicYear: true } }, enrolment: { include: { student: sel } } }, orderBy: { mark: "desc" }, take: 2000 }),
    db.gradeScale.findMany({ where: { grade: "A" }, orderBy: { effectiveFromYear: "desc" } }),
  ]);
  const aMin = (y: number) => scales.find((s) => s.effectiveFromYear <= y)?.minMark ?? 75;
  const out: SubjectStudent[] = [
    ...ol.map((g) => ({ studentId: g.olResult.student.id, studentName: g.olResult.student.fullName, admissionNo: g.olResult.student.admissionNo, source: `O/L ${g.subject}`, year: g.olResult.year })),
    ...al.map((g) => ({ studentId: g.alResult.student.id, studentName: g.alResult.student.fullName, admissionNo: g.alResult.student.admissionNo, source: `A/L ${g.subject}`, year: g.alResult.year })),
    ...marks
      .filter((m) => m.mark !== null && Number(m.mark) >= aMin(m.term.academicYear.year))
      .map((m) => ({ studentId: m.enrolment.student.id, studentName: m.enrolment.student.fullName, admissionNo: m.enrolment.student.admissionNo, source: `Term ${m.term.number} mark ${Number(m.mark)}`, year: m.term.academicYear.year })),
  ];
  return out.sort((a, b) => b.year - a.year || a.studentName.localeCompare(b.studentName)).slice(0, 200);
}
