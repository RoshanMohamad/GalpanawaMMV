import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Alert, Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { periodsFor, teacherLoad } from "@/lib/domain/timetable";
import { classLabel, loadClasses, loadRules, resolveYear, staffName, teachingStaff } from "@/lib/timetable/queries";
import { removeAssignment, saveAssignment } from "../actions";
import { YearPicker } from "../YearPicker";

export const metadata: Metadata = { title: "Teaching assignments" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** R-06: which teacher teaches which subject to which class, and each teacher's weekly load. */
export default async function AssignmentsPage({ searchParams }: PageProps<"/timetable/assignments">) {
  const user = await requireCapability("timetable.view");
  const sp = await searchParams;
  const year = await resolveYear(str(sp.year));
  if (!year) return <Alert tone="amber">No academic year has been set up.</Alert>;
  const edit = can(user.role, "timetable.edit");
  const [years, classes, staff, subjects, assignments, placed, rules] = await Promise.all([
    db.academicYear.findMany({ orderBy: { year: "desc" } }),
    loadClasses(year.id),
    teachingStaff(),
    db.subject.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    db.teachingAssignment.findMany({ where: { academicYearId: year.id }, include: { staff: true, subject: true, class: { include: { grade: true } } }, orderBy: [{ staff: { fullName: "asc" } }, { class: { grade: { level: "asc" } } }] }),
    db.timetableSlot.groupBy({ by: ["staffId"], where: { academicYearId: year.id }, _count: true }),
    loadRules(),
  ]);
  const total = periodsFor(rules, year.year, 6).total;
  const placedBy = new Map(placed.map((p) => [p.staffId, p._count]));
  const assignedBy = new Map<string, number>();
  for (const a of assignments) assignedBy.set(a.staffId, (assignedBy.get(a.staffId) ?? 0) + a.periodsPerWeek);

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <YearPicker years={years.map((y) => y.year)} year={year.year} />
      </Card>

      <Card title="Teacher workload" subtitle={`Free / relief periods = ${total} slots a week − periods assigned`}>
        <Table head={["Teacher", "Periods / week", "Placed", "Still to place", "Free / relief"]}>
          {staff.map((s) => {
            const l = teacherLoad(assignedBy.get(s.id) ?? 0, placedBy.get(s.id) ?? 0, total);
            return (
              <tr key={s.id}>
                <td>{staffName(s)}</td>
                <td className="font-semibold">{l.assigned}</td>
                <td>{l.scheduled}</td>
                <td>{l.toSchedule ? <Pill tone="amber">{l.toSchedule}</Pill> : 0}</td>
                <td>{l.overloaded ? <Pill tone="red">Overloaded</Pill> : l.free}</td>
              </tr>
            );
          })}
          {staff.length === 0 && (
            <tr>
              <td colSpan={5} className="text-muted">
                No teaching staff yet.
              </td>
            </tr>
          )}
        </Table>
      </Card>

      {edit && (
        <Card title="Assign a teacher" subtitle="Saving the same teacher, class and subject again changes the periods per week">
          <ActionForm action={saveAssignment} submitLabel="Save assignment" resetOnSuccess>
            <div className="grid gap-3 md:grid-cols-4">
              <Field label="Teacher" name="staffId">
                <select name="staffId" required className={inputClass}>
                  <option value="">Choose…</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {staffName(s)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Class" name="classId">
                <select name="classId" required className={inputClass}>
                  <option value="">Choose…</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {classLabel(c)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Subject" name="subjectId">
                <select name="subjectId" required className={inputClass}>
                  <option value="">Choose…</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Periods per week" name="periodsPerWeek">
                <input type="number" name="periodsPerWeek" min={1} max={40} defaultValue={4} required className={inputClass} />
              </Field>
            </div>
          </ActionForm>
        </Card>
      )}

      <Card title={`Assignments ${year.year}`}>
        <Table head={["Teacher", "Class", "Subject", "Periods / week", ""]}>
          {assignments.map((a) => (
            <tr key={a.id}>
              <td>{staffName(a.staff)}</td>
              <td className="font-semibold">
                {a.class.grade.level}-{a.class.name}
              </td>
              <td>{a.subject.name}</td>
              <td>{a.periodsPerWeek}</td>
              <td>
                {edit && (
                  <ActionForm action={removeAssignment} submitLabel="Remove" variant="danger" confirm="Remove this assignment?">
                    <input type="hidden" name="id" value={a.id} />
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
          {assignments.length === 0 && (
            <tr>
              <td colSpan={5} className="text-muted">
                No assignments for {year.year} yet.
              </td>
            </tr>
          )}
        </Table>
      </Card>
    </div>
  );
}
