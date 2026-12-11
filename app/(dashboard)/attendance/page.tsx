import type { Metadata } from "next";
import Link from "next/link";
import { Card, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { addDays, parseIso, todayIso } from "@/lib/domain/calendar";
import { formatDate } from "@/lib/domain/dates";
import { loadRegister } from "@/lib/attendance/queries";
import { classScope } from "@/lib/registry/scope";
import { TEACHER_EDIT_DAYS } from "@/lib/attendance/rules";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = { title: "Class register" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** R-12. Class Teachers land on their own class; clerks and the Principal pick any class and see which are still unmarked. */
export default async function RegisterPage({ searchParams }: PageProps<"/attendance">) {
  const user = await requireCapability("attendance.mark");
  const sp = await searchParams;
  const today = todayIso();
  const dateParam = str(sp.date);
  const date = parseIso(dateParam) && dateParam <= today ? dateParam : today;
  const year = Number(date.slice(0, 4));

  const classes = await db.class.findMany({
    where: { deletedAt: null, academicYear: { year }, ...classScope(user) },
    include: { grade: true, classTeacher: true, _count: { select: { enrolments: true } } },
    orderBy: [{ grade: { level: "asc" } }, { name: "asc" }],
  });
  const when = parseIso(date)!;
  const [subs, exceptions] = await Promise.all([
    db.attendanceSubmission.findMany({ where: { date: when, classId: { in: classes.map((c) => c.id) } }, select: { classId: true } }),
    db.$queryRaw<{ classId: string; status: string; n: bigint }[]>`
      SELECT e."classId", a."status"::text AS status, count(*) AS n
      FROM "StudentAttendance" a JOIN "Enrolment" e ON e.id = a."enrolmentId"
      WHERE a."date" = ${when} GROUP BY e."classId", a."status"`,
  ]);
  const marked = new Set(subs.map((s) => s.classId));
  const stat = (classId: string, status: string) => Number(exceptions.find((x) => x.classId === classId && x.status === status)?.n ?? 0);

  const requested = str(sp.classId);
  const classId = classes.find((c) => c.id === requested)?.id ?? (classes.length === 1 || user.role === "CLASS_TEACHER" ? classes[0]?.id : undefined);
  const reg = classId ? await loadRegister(user, classId, date) : null;
  const teacherLocked = user.role === "CLASS_TEACHER" && date < addDays(today, -TEACHER_EDIT_DAYS);

  const link = (c: string, d = date) => `/attendance?date=${d}&classId=${c}`;

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Date
            <input type="date" name="date" defaultValue={date} max={today} className={inputClass} />
          </label>
          {classes.length > 1 && (
            <label className="flex flex-col gap-1 text-xs font-medium">
              Class
              <select name="classId" defaultValue={classId ?? ""} className={inputClass}>
                <option value="">All classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.grade.level}-{c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
          <Link href={`/attendance?date=${addDays(date, -1)}${classId ? `&classId=${classId}` : ""}`} className="rounded-lg border border-line px-3 py-2.5 text-sm">
            ‹ Previous day
          </Link>
          {date < today && (
            <Link href={`/attendance?date=${addDays(date, 1)}${classId ? `&classId=${classId}` : ""}`} className="rounded-lg border border-line px-3 py-2.5 text-sm">
              Next day ›
            </Link>
          )}
        </form>
        <p className="mt-2 text-xs text-muted">{formatDate(when)}</p>
      </Card>

      {reg ? (
        <Card title={`Class ${reg.cls.label} · ${formatDate(when)}`} subtitle={`${reg.students.length} students`} actions={reg.submitted ? <Pill tone="green">Submitted</Pill> : <Pill tone="amber">Not marked</Pill>}>
          {!reg.isSchoolDay ? (
            <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm font-medium text-warn">
              {reg.holidayNote ?? "This is not a school day"} — no register is needed. If school was open, the Principal can mark the day open in Settings › School calendar.
            </p>
          ) : reg.students.length === 0 ? (
            <p className="text-sm text-muted">No students are placed in this class.</p>
          ) : (
            <RegisterForm
              key={`${reg.cls.id}-${date}-${reg.submitted?.at.getTime() ?? 0}`}
              classId={reg.cls.id}
              date={date}
              students={reg.students}
              readOnly={teacherLocked}
              submittedNote={reg.submitted ? `Submitted by ${reg.submitted.byName} on ${formatDate(reg.submitted.at)}` : null}
            />
          )}
        </Card>
      ) : (
        <Card title={`All classes · ${formatDate(when)}`} subtitle="Tap a class to mark or review its register">
          <Table head={["Class", "Class teacher", "Students", "Register", "Absent", "Late"]}>
            {classes.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">
                  <Link href={link(c.id)} className="text-navy hover:underline">
                    {c.grade.level}-{c.name}
                  </Link>
                </td>
                <td>{c.classTeacher?.nameWithInitials ?? c.classTeacher?.fullName ?? "—"}</td>
                <td>{c._count.enrolments}</td>
                <td>{marked.has(c.id) ? <Pill tone="green">Submitted</Pill> : <Pill tone="amber">Not marked</Pill>}</td>
                <td>{marked.has(c.id) ? stat(c.id, "ABSENT") : "—"}</td>
                <td>{marked.has(c.id) ? stat(c.id, "LATE") : "—"}</td>
              </tr>
            ))}
            {classes.length === 0 && (
              <tr>
                <td colSpan={6} className="text-muted">
                  No classes for {year}.
                </td>
              </tr>
            )}
          </Table>
        </Card>
      )}
    </div>
  );
}
