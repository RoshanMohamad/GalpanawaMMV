import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/current-user";
import { isScopedToOwnClass } from "@/lib/auth/permissions";
import { isSchoolDay, parseIso, todayIso } from "@/lib/domain/calendar";
import { PASS_GRADES, scaleForYear } from "@/lib/domain/grading";
import { loadOverrides } from "@/lib/attendance/queries";
import { classScope } from "@/lib/registry/scope";
import { getSetting } from "@/lib/settings";

/** Today's attendance picture: how many class registers are in, who is away, overall attendance. */
export async function todayAttendance(user: CurrentUser) {
  const today = todayIso();
  const when = parseIso(today)!;
  const overrides = await loadOverrides(today, today);
  const schoolDay = isSchoolDay(today, overrides);
  const year = await db.academicYear.findFirst({ where: { year: Number(today.slice(0, 4)) } });
  const empty = { today, schoolDay, classes: 0, submitted: 0, unmarked: [] as string[], students: 0, absent: 0, late: 0, percent: null as number | null };
  if (!year) return empty;
  const classes = await db.class.findMany({ where: { academicYearId: year.id, deletedAt: null, ...classScope(user) }, include: { grade: true }, orderBy: [{ grade: { level: "asc" } }, { name: "asc" }] });
  if (!schoolDay || classes.length === 0) return { ...empty, classes: classes.length };
  const ids = classes.map((c) => c.id);
  const [subs, counts, lateCounts] = await Promise.all([
    db.attendanceSubmission.findMany({ where: { date: when, classId: { in: ids } }, select: { classId: true } }),
    db.$queryRaw<{ classId: string; status: string; n: bigint }[]>`
      SELECT e."classId", a."status"::text AS status, count(*) AS n FROM "StudentAttendance" a JOIN "Enrolment" e ON e.id = a."enrolmentId"
      WHERE a."date" = ${when} AND e."classId" = ANY(${ids}) GROUP BY e."classId", a."status"`,
    getSetting("attendance.lateCountsAsPresent"),
  ]);
  const done = new Set(subs.map((s) => s.classId));
  const enrolled = await db.enrolment.groupBy({ by: ["classId"], where: { classId: { in: [...done] }, student: { deletedAt: null, OR: [{ leavingDate: null }, { leavingDate: { gte: when } }] } }, _count: true });
  const students = enrolled.reduce((a, e) => a + e._count, 0);
  const num = (s: string) => counts.filter((c) => c.status === s && done.has(c.classId)).reduce((a, c) => a + Number(c.n), 0);
  const absent = num("ABSENT");
  const late = num("LATE");
  const present = students - absent - (lateCounts ? 0 : late);
  return {
    today,
    schoolDay,
    classes: classes.length,
    submitted: done.size,
    unmarked: classes.filter((c) => !done.has(c.id)).map((c) => `${c.grade.level}-${c.name}`),
    students,
    absent,
    late,
    percent: students ? Math.round((present / students) * 1000) / 10 : null,
  };
}

export async function staffAwayToday() {
  const when = parseIso(todayIso())!;
  const [leaves, pending] = await Promise.all([
    db.leave.findMany({ where: { approvedAt: { not: null }, rejectedAt: null, fromDate: { lte: when }, toDate: { gte: when } }, include: { staff: true, leaveType: true }, orderBy: { staff: { fullName: "asc" } } }),
    db.leave.count({ where: { approvedAt: null, rejectedAt: null } }),
  ]);
  return { away: leaves.map((l) => ({ name: l.staff.nameWithInitials ?? l.staff.fullName, type: l.leaveType.name, half: l.halfDay })), pending };
}

/** The latest term that has marks: school average, pass rate and the best and weakest classes. */
export async function latestExamSummary(user: CurrentUser) {
  const [latest] = await db.$queryRaw<{ year: number; term: number }[]>`
    SELECT y.year, t.number AS term FROM "ExamMark" m JOIN "Term" t ON t.id = m."termId" JOIN "AcademicYear" y ON y.id = t."academicYearId"
    GROUP BY y.year, t.number ORDER BY y.year DESC, t.number DESC LIMIT 1`;
  if (!latest) return null;
  const scale = scaleForYear(await db.gradeScale.findMany(), latest.year);
  const pass = Math.min(...scale.filter((b) => PASS_GRADES.has(b.grade)).map((b) => b.minMark));
  const scoped = isScopedToOwnClass(user.role);
  const rows = await db.$queryRaw<{ label: string; n: bigint; avg: number; passed: bigint }[]>`
    SELECT g.level || '-' || c.name AS label, count(*) AS n, avg(m.mark)::float AS avg, count(*) FILTER (WHERE m.mark >= ${pass}) AS passed
    FROM "ExamMark" m
    JOIN "Term" t ON t.id = m."termId" JOIN "AcademicYear" y ON y.id = t."academicYearId"
    JOIN "Enrolment" e ON e.id = m."enrolmentId" JOIN "Class" c ON c.id = e."classId" JOIN "Grade" g ON g.id = c."gradeId"
    WHERE y.year = ${latest.year} AND t.number = ${latest.term} AND NOT m."isAbsent" AND m.mark IS NOT NULL
      AND (${!scoped} OR c."classTeacherId" = ${user.staffId ?? ""})
    GROUP BY g.level, c.name ORDER BY g.level, c.name`;
  const classes = rows.map((r) => ({ label: r.label, average: Math.round(r.avg * 10) / 10, passRate: Math.round((Number(r.passed) / Number(r.n)) * 1000) / 10, marks: Number(r.n) }));
  const total = classes.reduce((a, c) => a + c.marks, 0);
  const sorted = [...classes].sort((a, b) => b.average - a.average);
  return {
    year: latest.year,
    term: latest.term,
    passMark: pass,
    classes: classes.length,
    average: total ? Math.round((classes.reduce((a, c) => a + c.average * c.marks, 0) / total) * 10) / 10 : null,
    passRate: total ? Math.round((classes.reduce((a, c) => a + (c.passRate * c.marks) / 100, 0) / total) * 1000) / 10 : null,
    best: sorted.slice(0, 3),
    weakest: sorted.length > 3 ? sorted.slice(-3).reverse() : [],
  };
}

export async function waitingCertificates() {
  return db.certificate.count({ where: { status: "WAITING_SIGN_OFF" } });
}
