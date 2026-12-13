import type { Metadata } from "next";
import { Alert, Card, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { periodsFor } from "@/lib/domain/timetable";
import { classLabel, loadClasses, loadRules, resolveYear, staffName } from "@/lib/timetable/queries";
import { SlotGrid } from "../SlotGrid";
import { YearPicker } from "../YearPicker";

export const metadata: Metadata = { title: "Class timetable" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** R-08 and R-10: class timetable, editable by the Principal and clerks, with clash detection. */
export default async function ClassTimetablePage({ searchParams }: PageProps<"/timetable/classes">) {
  const user = await requireCapability("timetable.view");
  const sp = await searchParams;
  const year = await resolveYear(str(sp.year));
  if (!year) return <Alert tone="amber">No academic year has been set up.</Alert>;
  const [years, classes, rules] = await Promise.all([db.academicYear.findMany({ orderBy: { year: "desc" } }), loadClasses(year.id), loadRules()]);
  const own = user.staffId ? classes.find((c) => c.classTeacherId === user.staffId) : undefined;
  const cls = classes.find((c) => c.id === str(sp.classId)) ?? own ?? classes[0];
  const edit = can(user.role, "timetable.edit");

  let body = <Alert tone="amber">No classes in {year.year}.</Alert>;
  if (cls) {
    const { days, periods } = periodsFor(rules, year.year, cls.grade.level);
    const [assignments, slots] = await Promise.all([
      db.teachingAssignment.findMany({ where: { classId: cls.id, academicYearId: year.id }, include: { subject: true, staff: true }, orderBy: [{ subject: { name: "asc" } }] }),
      db.timetableSlot.findMany({ where: { classId: cls.id, academicYearId: year.id } }),
    ]);
    const key = (s: { subjectId: string; staffId: string }) => assignments.find((a) => a.subjectId === s.subjectId && a.staffId === s.staffId)?.id ?? null;
    const initial = Object.fromEntries(slots.map((s) => [`${s.day}-${s.period}`, { assignmentId: key(s), room: s.room ?? "" }]));
    body = (
      <Card
        title={`Class ${classLabel(cls)} · ${year.year}`}
        subtitle={cls.classTeacher ? `Class teacher: ${staffName(cls.classTeacher)} · ${days} days × ${periods} periods` : `${days} days × ${periods} periods`}
        actions={
          <span className="flex gap-2">
            <a href={`/api/timetable/class/pdf?year=${year.year}&id=${cls.id}`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
              PDF
            </a>
            <a href={`/api/timetable/class/xlsx?year=${year.year}&id=${cls.id}`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
              Excel
            </a>
          </span>
        }
      >
        <SlotGrid key={`${cls.id}-${year.id}`} classId={cls.id} days={days} periods={periods} readOnly={!edit} initial={initial} options={assignments.map((a) => ({ id: a.id, subject: a.subject.name, teacher: staffName(a.staff), required: a.periodsPerWeek }))} />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <YearPicker years={years.map((y) => y.year)} year={year.year}>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Class
            <select name="classId" defaultValue={cls?.id} className={inputClass}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {classLabel(c)}
                </option>
              ))}
            </select>
          </label>
        </YearPicker>
      </Card>
      {body}
    </div>
  );
}
