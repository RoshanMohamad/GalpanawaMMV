import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { MAX_GRADE } from "@/lib/domain/promotion";
import { currentYear, listClassOptions } from "@/lib/registry/queries";
import { promoteClass } from "../actions";

export const metadata: Metadata = { title: "Year-end promotion" };

/** R-02: promote a whole class to the next grade, marking exceptions (repeat / left) per student. */
export default async function PromotionPage({ searchParams }: PageProps<"/students/promotion">) {
  await requireCapability("registry.edit");
  const sp = await searchParams;
  const cur = await currentYear();
  const year = Number(typeof sp.year === "string" ? sp.year : cur?.year) || new Date().getFullYear();
  const classId = typeof sp.classId === "string" ? sp.classId : "";
  const toYear = year + 1;

  const [fromClasses, selected] = await Promise.all([
    listClassOptions({ academicYear: { year } }),
    classId
      ? db.class.findFirst({
          where: { id: classId, deletedAt: null },
          include: {
            grade: true,
            academicYear: true,
            enrolments: { where: { status: "ACTIVE" }, include: { student: true }, orderBy: { student: { fullName: "asc" } } },
          },
        })
      : null,
  ]);

  const grade = selected?.grade.level ?? 0;
  const upClasses = await classesInGrade(toYear, grade + 1);
  const sameClasses = await classesInGrade(toYear, grade);

  return (
    <div className="flex flex-col gap-5">
      <Card title="Choose a class to promote" subtitle="Run this once per class at the end of the school year. Everyone defaults to “Promote”; change the exceptions.">
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Year ending
            <input name="year" type="number" defaultValue={year} className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Class
            <select name="classId" defaultValue={classId} className={inputClass}>
              <option value="">Choose…</option>
              {fromClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Load students</button>
        </form>
        {fromClasses.length === 0 && <p className="mt-3 text-sm text-muted">No classes for {year}. Create them under Classes first.</p>}
      </Card>

      {selected && (
        <Card
          title={`Promote ${selected.grade.level}-${selected.name} (${selected.academicYear.year}) into ${toYear}`}
          subtitle={selected.enrolments.length === 0 ? "No active students — this class may already be promoted." : `${selected.enrolments.length} students`}
        >
          {selected.enrolments.length > 0 && (
            <ActionForm action={promoteClass} submitLabel="Apply promotion" confirm="Apply this promotion? Each student's choice will be saved.">
              <input type="hidden" name="fromClassId" value={selected.id} />
              <input type="hidden" name="toYear" value={toYear} />
              <div className="grid gap-4 sm:grid-cols-2">
                {grade < MAX_GRADE ? (
                  <Field label={`Promoted students go to (Grade ${grade + 1} in ${toYear})`} name="promoteTo" hint={upClasses.length === 0 ? `No Grade ${grade + 1} class in ${toYear} yet — use “Copy classes” first.` : undefined}>
                    <select id="promoteTo" name="promoteTo" className={inputClass} defaultValue="">
                      <option value="">Choose class…</option>
                      {upClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <p className="self-end text-sm text-muted">Grade 13 students complete school when promoted.</p>
                )}
                <Field label={`Repeating students stay in (Grade ${grade} in ${toYear})`} name="repeatIn">
                  <select id="repeatIn" name="repeatIn" className={inputClass} defaultValue="">
                    <option value="">Choose class… (only if someone repeats)</option>
                    {sameClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="If anyone left: leaving date (optional)" name="leavingDate" hint={`Defaults to 31/12/${selected.academicYear.year}`}>
                  <input id="leavingDate" name="leavingDate" type="date" className={inputClass} />
                </Field>
                <Field label="If anyone left: reason (optional)" name="leavingReason">
                  <input id="leavingReason" name="leavingReason" className={inputClass} />
                </Field>
              </div>
              <Table head={["Admission no", "Name", "Promote", "Repeat", "Left school"]}>
                {selected.enrolments.map((e) => (
                  <tr key={e.id}>
                    <td className="font-mono text-xs">{e.student.admissionNo}</td>
                    <td className="font-medium">{e.student.fullName}</td>
                    {(["PROMOTE", "REPEAT", "LEFT"] as const).map((d) => (
                      <td key={d}>
                        <input type="radio" name={`d_${e.id}`} value={d} defaultChecked={d === "PROMOTE"} aria-label={`${e.student.fullName}: ${d.toLowerCase()}`} className="h-5 w-5" />
                      </td>
                    ))}
                  </tr>
                ))}
              </Table>
            </ActionForm>
          )}
        </Card>
      )}
    </div>
  );
}

function classesInGrade(year: number, level: number) {
  return level > MAX_GRADE || level < 1 ? Promise.resolve([]) : listClassOptions({ academicYear: { year }, grade: { level } });
}
