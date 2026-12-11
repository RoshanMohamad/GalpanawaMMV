import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { currentYear, listTeachingStaff } from "@/lib/registry/queries";
import { copyClasses, createClass, setClassTeacher } from "../actions";

export const metadata: Metadata = { title: "Classes" };

export default async function ClassesPage({ searchParams }: PageProps<"/students/classes">) {
  await requireCapability("registry.edit");
  const sp = await searchParams;
  const cur = await currentYear();
  const year = Number(typeof sp.year === "string" ? sp.year : cur?.year) || new Date().getFullYear();

  const [classes, teachers, years] = await Promise.all([
    db.class.findMany({
      where: { deletedAt: null, academicYear: { year } },
      include: { grade: true, classTeacher: true, _count: { select: { enrolments: true } } },
      orderBy: [{ grade: { level: "asc" } }, { name: "asc" }],
    }),
    listTeachingStaff(),
    db.academicYear.findMany({ orderBy: { year: "desc" } }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <Card title={`Classes in ${year}`} subtitle="Each class belongs to one school year. Students are placed in classes per year.">
        <form method="get" className="mb-4 flex items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Year
            <select name="year" defaultValue={year} className={inputClass}>
              {years.map((y) => (
                <option key={y.id} value={y.year}>
                  {y.year}
                </option>
              ))}
            </select>
          </label>
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
        </form>
        <Table head={["Class", "Medium", "Students", "Class teacher"]}>
          {classes.map((c) => (
            <tr key={c.id}>
              <td className="font-semibold">
                {c.grade.level}-{c.name}
              </td>
              <td>{c.medium.charAt(0) + c.medium.slice(1).toLowerCase()}</td>
              <td>{c._count.enrolments}</td>
              <td>
                <ActionForm action={setClassTeacher} submitLabel="Save" variant="secondary" className="flex-row items-center">
                  <input type="hidden" name="classId" value={c.id} />
                  <select name="classTeacherId" defaultValue={c.classTeacherId ?? ""} className={inputClass} aria-label={`Class teacher for ${c.grade.level}-${c.name}`}>
                    <option value="">Not assigned</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nameWithInitials ?? t.fullName}
                      </option>
                    ))}
                  </select>
                </ActionForm>
              </td>
            </tr>
          ))}
          {classes.length === 0 && (
            <tr>
              <td colSpan={4} className="text-muted">
                No classes for {year} yet.
              </td>
            </tr>
          )}
        </Table>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Add a class">
          <ActionForm action={createClass} submitLabel="Create class" resetOnSuccess>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Year" name="year">
                <input id="year" name="year" type="number" min={2010} max={2040} defaultValue={year} className={inputClass} required />
              </Field>
              <Field label="Grade" name="grade">
                <input id="grade" name="grade" type="number" min={1} max={13} className={inputClass} required />
              </Field>
              <Field label="Class name" name="name" hint="A, B, Arts, Bio…">
                <input id="name" name="name" className={inputClass} required />
              </Field>
              <Field label="Medium" name="medium">
                <select id="medium" name="medium" className={inputClass} defaultValue="TAMIL">
                  <option value="TAMIL">Tamil</option>
                  <option value="SINHALA">Sinhala</option>
                  <option value="ENGLISH">English</option>
                </select>
              </Field>
            </div>
          </ActionForm>
        </Card>

        <Card title="Copy classes to a new year" subtitle="Creates the same classes (and class teachers) in the new year. Existing ones are skipped.">
          <ActionForm action={copyClasses} submitLabel="Copy classes">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="From year" name="fromYear">
                <input id="fromYear" name="fromYear" type="number" defaultValue={year} className={inputClass} required />
              </Field>
              <Field label="To year" name="toYear">
                <input id="toYear" name="toYear" type="number" defaultValue={year + 1} className={inputClass} required />
              </Field>
            </div>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
