import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Card, Pill, StatCard, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { todayIso } from "@/lib/domain/calendar";
import { loadClassPeriod } from "@/lib/attendance/queries";
import { resolvePeriod } from "@/lib/attendance/period";
import { classScope } from "@/lib/registry/scope";

export const metadata: Metadata = { title: "Attendance reports" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const LOW = 90;

/** R-13: monthly, termly and annual attendance % per student and per class. */
export default async function ReportsPage({ searchParams }: PageProps<"/attendance/reports">) {
  const user = await requireCapability("attendance.mark");
  const sp = await searchParams;
  const today = todayIso();
  const year = Number(str(sp.year)) || Number(today.slice(0, 4));
  const classes = await db.class.findMany({ where: { deletedAt: null, academicYear: { year }, ...classScope(user) }, include: { grade: true }, orderBy: [{ grade: { level: "asc" } }, { name: "asc" }] });
  const classId = classes.find((c) => c.id === str(sp.classId))?.id ?? classes[0]?.id;
  const defaultPeriod = year === Number(today.slice(0, 4)) ? `month:${today.slice(0, 7)}` : "year";
  const periodRaw = str(sp.period) || defaultPeriod;
  const period = await resolvePeriod(year, periodRaw);
  const data = classId ? await loadClassPeriod(user, classId, period.from, period.to) : null;
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  const exportQuery = classId ? `period=${encodeURIComponent(periodRaw)}` : "";

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Year
            <input type="number" name="year" defaultValue={year} min={2010} max={2040} className={`${inputClass} w-28`} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Class
            <select name="classId" defaultValue={classId} className={inputClass}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.grade.level}-{c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Period
            <select name="period" defaultValue={periodRaw} className={inputClass}>
              <option value="year">Whole year</option>
              {[1, 2, 3].map((n) => (
                <option key={n} value={`term:${n}`}>
                  Term {n}
                </option>
              ))}
              {months.map((m) => (
                <option key={m} value={`month:${m}`}>
                  Month {m}
                </option>
              ))}
            </select>
          </label>
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
        </form>
      </Card>

      {!data ? (
        <Alert tone="amber">No class found for {year}.</Alert>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard title="Class attendance" value={data.overall.percent === null ? "—" : `${data.overall.percent}%`} note={`${period.label} · ${data.cls.label}`} tone={data.overall.percent !== null && data.overall.percent < LOW ? "amber" : "green"} />
            <StatCard title="School days marked" value={`${data.markedDays.length} of ${data.schoolDays.length}`} note="Days with a submitted register" />
            <StatCard title="Absences" value={data.overall.absent} note="Student-days" />
            <StatCard title="Late marks" value={data.overall.late} note={data.lateCountsAsPresent ? "Counted as present" : "Counted as absent"} />
          </div>
          {data.notMarked.length > 0 && (
            <Alert tone="amber">
              {data.notMarked.length} school day{data.notMarked.length === 1 ? "" : "s"} have no register yet and are left out of the percentages: {data.notMarked.slice(0, 8).join(", ")}
              {data.notMarked.length > 8 ? "…" : ""}
            </Alert>
          )}
          <Card
            title={`Class ${data.cls.label} · ${period.label}`}
            subtitle={`Below ${LOW}% is highlighted`}
            actions={
              <div className="flex gap-2">
                <Link href={`/api/attendance/${data.cls.id}/report?${exportQuery}&format=xlsx`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
                  Excel
                </Link>
                <Link href={`/api/attendance/${data.cls.id}/report?${exportQuery}&format=pdf`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
                  PDF
                </Link>
                {period.kind === "month" && (
                  <>
                    <Link href={`/api/attendance/${data.cls.id}/report?${exportQuery}&layout=register&format=xlsx`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
                      Register Excel
                    </Link>
                    <Link href={`/api/attendance/${data.cls.id}/report?${exportQuery}&layout=register&format=pdf`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
                      Register PDF
                    </Link>
                  </>
                )}
              </div>
            }
          >
            <Table head={["#", "Admission no", "Student", "School days", "Present", "Late", "Absent", "Attendance"]}>
              {data.students.map((s, i) => (
                <tr key={s.enrolmentId}>
                  <td>{i + 1}</td>
                  <td className="font-mono text-xs">{s.admissionNo}</td>
                  <td>
                    <Link href={`/students/${s.studentId}`} className="text-navy hover:underline">
                      {s.fullName}
                    </Link>
                  </td>
                  <td>{s.summary.schoolDays}</td>
                  <td>{s.summary.present}</td>
                  <td>{s.summary.late}</td>
                  <td>{s.summary.absent}</td>
                  <td>{s.summary.percent === null ? "—" : <Pill tone={s.summary.percent < LOW ? "red" : "green"}>{s.summary.percent}%</Pill>}</td>
                </tr>
              ))}
              {data.students.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-muted">
                    No students in this class.
                  </td>
                </tr>
              )}
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
