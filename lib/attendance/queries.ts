import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/current-user";
import { summariseAttendance, marksFromExceptions, type AttendanceSummary } from "@/lib/domain/attendance";
import { schoolDaysBetween, todayIso, toIso, parseIso, type Iso, type Overrides } from "@/lib/domain/calendar";
import { classScope } from "@/lib/registry/scope";
import { getSetting } from "@/lib/settings";

const d = (iso: Iso) => parseIso(iso)!;

/** SchoolDay rows in a range as an override map (true = open, false = closed). */
export async function loadOverrides(from: Iso, to: Iso): Promise<Map<Iso, boolean>> {
  const rows = await db.schoolDay.findMany({ where: { date: { gte: d(from), lte: d(to) } } });
  return new Map(rows.map((r) => [toIso(r.date), r.isSchoolDay]));
}

export type RegisterStudent = { enrolmentId: string; studentId: string; admissionNo: string; fullName: string; status: "PRESENT" | "ABSENT" | "LATE" };

export type Register = {
  cls: { id: string; label: string; year: number };
  date: Iso;
  isSchoolDay: boolean;
  holidayNote: string | null;
  submitted: { at: Date; byName: string } | null;
  students: RegisterStudent[];
};

/** One class on one date: who is in it and what is recorded. Class Teachers only get their own classes. */
export async function loadRegister(user: CurrentUser, classId: string, date: Iso): Promise<Register | null> {
  const cls = await db.class.findFirst({ where: { id: classId, deletedAt: null, ...classScope(user) }, include: { grade: true, academicYear: true } });
  if (!cls) return null;
  const when = d(date);
  const [override, submission, enrolments] = await Promise.all([
    db.schoolDay.findUnique({ where: { date: when } }),
    db.attendanceSubmission.findUnique({ where: { classId_date: { classId, date: when } } }),
    db.enrolment.findMany({
      where: { classId, student: { deletedAt: null, OR: [{ leavingDate: null }, { leavingDate: { gte: when } }] } },
      include: { student: true, attendance: { where: { date: when } } },
      orderBy: { student: { fullName: "asc" } },
    }),
  ]);
  const weekdayOpen = (() => {
    const w = when.getUTCDay();
    return w >= 1 && w <= 5;
  })();
  const submitter = submission ? await db.user.findUnique({ where: { id: submission.submittedById }, select: { displayName: true } }) : null;
  return {
    cls: { id: cls.id, label: `${cls.grade.level}-${cls.name}`, year: cls.academicYear.year },
    date,
    isSchoolDay: override ? override.isSchoolDay : weekdayOpen,
    holidayNote: override && !override.isSchoolDay ? (override.note ?? "School closed") : null,
    submitted: submission ? { at: submission.submittedAt, byName: submitter?.displayName ?? "—" } : null,
    students: enrolments.map((e) => ({
      enrolmentId: e.id,
      studentId: e.studentId,
      admissionNo: e.student.admissionNo,
      fullName: e.student.fullName,
      status: e.attendance[0]?.status ?? "PRESENT",
    })),
  };
}

export type StudentPeriod = { enrolmentId: string; studentId: string; admissionNo: string; fullName: string; summary: AttendanceSummary; byDay: Map<Iso, "ABSENT" | "LATE"> };

export type ClassPeriod = {
  cls: { id: string; label: string; year: number };
  from: Iso;
  to: Iso;
  /** School days in the period that have already happened. */
  schoolDays: Iso[];
  /** Of those, days the register was submitted. */
  markedDays: Iso[];
  notMarked: Iso[];
  students: StudentPeriod[];
  overall: AttendanceSummary & { students: number };
  lateCountsAsPresent: boolean;
  overrides: Overrides;
};

/** Attendance for one class over a period (month, term or year). Days with no submitted register never count as present. */
export async function loadClassPeriod(user: CurrentUser, classId: string, from: Iso, to: Iso): Promise<ClassPeriod | null> {
  const cls = await db.class.findFirst({ where: { id: classId, deletedAt: null, ...classScope(user) }, include: { grade: true, academicYear: true } });
  if (!cls) return null;
  const upTo = to < todayIso() ? to : todayIso();
  const [overrides, submissions, enrolments, lateCounts] = await Promise.all([
    loadOverrides(from, to),
    db.attendanceSubmission.findMany({ where: { classId, date: { gte: d(from), lte: d(to) } }, select: { date: true } }),
    db.enrolment.findMany({ where: { classId, student: { deletedAt: null } }, include: { student: true }, orderBy: { student: { fullName: "asc" } } }),
    getSetting("attendance.lateCountsAsPresent"),
  ]);
  const exceptions = await db.studentAttendance.findMany({ where: { date: { gte: d(from), lte: d(to) }, enrolmentId: { in: enrolments.map((e) => e.id) } } });
  const byEnrolment = new Map<string, Map<Iso, "ABSENT" | "LATE">>();
  for (const x of exceptions) (byEnrolment.get(x.enrolmentId) ?? byEnrolment.set(x.enrolmentId, new Map()).get(x.enrolmentId)!).set(toIso(x.date), x.status);

  const schoolDays = schoolDaysBetween(from, upTo, overrides);
  const submitted = new Set(submissions.map((s) => toIso(s.date)));
  const markedDays = schoolDays.filter((x) => submitted.has(x));
  const notMarked = schoolDays.filter((x) => !submitted.has(x));

  const students: StudentPeriod[] = enrolments.map((e) => {
    const leave = e.student.leavingDate ? toIso(e.student.leavingDate) : null;
    const days = leave ? schoolDays.filter((x) => x <= leave) : schoolDays;
    const byDay = byEnrolment.get(e.id) ?? new Map();
    const { marks } = marksFromExceptions(days, submitted, byDay);
    return { enrolmentId: e.id, studentId: e.studentId, admissionNo: e.student.admissionNo, fullName: e.student.fullName, summary: summariseAttendance(marks, { lateCountsAsPresent: lateCounts }), byDay };
  });

  const totals = students.reduce((a, s) => ({ days: a.days + s.summary.schoolDays, present: a.present + s.summary.present, absent: a.absent + s.summary.absent, late: a.late + s.summary.late }), { days: 0, present: 0, absent: 0, late: 0 });
  return {
    cls: { id: cls.id, label: `${cls.grade.level}-${cls.name}`, year: cls.academicYear.year },
    from,
    to,
    schoolDays,
    markedDays,
    notMarked,
    students,
    overall: { schoolDays: markedDays.length, present: totals.present, absent: totals.absent, late: totals.late, percent: totals.days ? Math.round((totals.present / totals.days) * 1000) / 10 : null, students: students.length },
    lateCountsAsPresent: lateCounts,
    overrides,
  };
}

/** A student's attendance for each month of a year, for the student page. */
export async function studentYearAttendance(enrolmentId: string, classId: string, year: number) {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const upTo = to < todayIso() ? to : todayIso();
  const [overrides, submissions, exceptions, lateCounts] = await Promise.all([
    loadOverrides(from, to),
    db.attendanceSubmission.findMany({ where: { classId, date: { gte: d(from), lte: d(to) } }, select: { date: true } }),
    db.studentAttendance.findMany({ where: { enrolmentId } }),
    getSetting("attendance.lateCountsAsPresent"),
  ]);
  const submitted = new Set(submissions.map((s) => toIso(s.date)));
  const ex = new Map(exceptions.map((x) => [toIso(x.date), x.status]));
  const days = schoolDaysBetween(from, upTo, overrides);
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    const inMonth = days.filter((x) => x.startsWith(key));
    const { marks } = marksFromExceptions(inMonth, submitted, ex);
    return { month: i + 1, summary: summariseAttendance(marks, { lateCountsAsPresent: lateCounts }) };
  });
  const { marks } = marksFromExceptions(days, submitted, ex);
  return { months, year: summariseAttendance(marks, { lateCountsAsPresent: lateCounts }) };
}
