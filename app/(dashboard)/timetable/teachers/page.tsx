import type { Metadata } from "next";
import { Alert, Card, Pill, StatCard, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { DAY_NAMES, teacherLoad } from "@/lib/domain/timetable";
import { loadSlots, resolveYear, staffName, teachingStaff } from "@/lib/timetable/queries";
import { YearPicker } from "../YearPicker";

export const metadata: Metadata = { title: "Teacher timetable" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** R-07: one teacher's week, with periods taught and free/relief periods. */
export default async function TeacherTimetablePage({ searchParams }: PageProps<"/timetable/teachers">) {
  const user = await requireCapability("timetable.view");
  const sp = await searchParams;
  const year = await resolveYear(str(sp.year));
  if (!year) return <Alert tone="amber">No academic year has been set up.</Alert>;
  const [years, staff] = await Promise.all([db.academicYear.findMany({ orderBy: { year: "desc" } }), teachingStaff()]);
  const teacher = staff.find((s) => s.id === str(sp.staffId)) ?? staff.find((s) => s.id === user.staffId) ?? staff[0];
  const slots = teacher ? await loadSlots(year.id, { staffId: teacher.id }) : [];
  const assigned = teacher ? (await db.teachingAssignment.aggregate({ _sum: { periodsPerWeek: true }, where: { academicYearId: year.id, staffId: teacher.id } }))._sum.periodsPerWeek ?? 0 : 0;
  const periods = Math.max(8, ...slots.map((s) => s.period));
  const days = 5;
  const load = teacherLoad(assigned, slots.length, days * periods);
  const at = new Map(slots.map((s) => [`${s.day}-${s.period}`, s]));

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <YearPicker years={years.map((y) => y.year)} year={year.year}>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Teacher
            <select name="staffId" defaultValue={teacher?.id} className={inputClass}>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {staffName(s)} ({s.staffNo})
                </option>
              ))}
            </select>
          </label>
        </YearPicker>
      </Card>
      {!teacher ? (
        <Alert tone="amber">No teaching staff yet.</Alert>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard title="Periods per week" value={load.assigned} note="Assigned" />
            <StatCard title="Placed in timetable" value={load.scheduled} note={load.toSchedule ? `${load.toSchedule} still to place` : "All placed"} tone={load.toSchedule ? "amber" : "green"} />
            <StatCard title="Free / relief periods" value={load.free} note={`Of ${days * periods} a week`} tone="navy" />
            <StatCard title="Load" value={load.overloaded ? "Overloaded" : "OK"} tone={load.overloaded ? "red" : "green"} />
          </div>
          <Card
            title={`${teacher.fullName} · ${year.year}`}
            actions={
              <span className="flex gap-2">
                <a href={`/api/timetable/teacher/pdf?year=${year.year}&id=${teacher.id}`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
                  PDF
                </a>
                <a href={`/api/timetable/teacher/xlsx?year=${year.year}&id=${teacher.id}`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
                  Excel
                </a>
              </span>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="w-16 bg-sky-soft p-2 text-left text-xs text-navy">Period</th>
                    {[1, 2, 3, 4, 5].map((d) => (
                      <th key={d} className="bg-sky-soft p-2 text-left text-xs text-navy">
                        {DAY_NAMES[d]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: periods }, (_, p) => (
                    <tr key={p}>
                      <th className="border-b border-line p-2 text-left text-xs text-muted">{p + 1}</th>
                      {[1, 2, 3, 4, 5].map((d) => {
                        const s = at.get(`${d}-${p + 1}`);
                        return (
                          <td key={d} className="border-b border-line p-2">
                            {s ? (
                              <>
                                <p className="font-semibold">
                                  {s.class.grade.level}-{s.class.name}
                                </p>
                                <p className="text-xs text-muted">
                                  {s.subject.name}
                                  {s.room && ` · ${s.room}`}
                                </p>
                              </>
                            ) : (
                              <Pill tone="muted">Free</Pill>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
