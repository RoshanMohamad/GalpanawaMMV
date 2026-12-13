import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/forms/ActionForm";
import { PageBody, Topbar } from "@/components/shell/Topbar";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { classScope } from "@/lib/registry/scope";
import { currentYear, listYears } from "@/lib/registry/queries";
import { lockTerm, unlockTerm } from "./actions";

export const metadata: Metadata = { title: "Term Exams" };

export default async function ExamsPage({ searchParams }: PageProps<"/exams">) {
  const user = await requireCapability("marks.enter");
  const sp = await searchParams;
  const cur = await currentYear();
  const year = Number(typeof sp.year === "string" ? sp.year : cur?.year) || new Date().getFullYear();
  const canLock = can(user.role, "marks.lock");

  const [years, classes, terms, counts] = await Promise.all([
    listYears(),
    db.class.findMany({
      where: { deletedAt: null, academicYear: { year }, ...classScope(user) },
      include: { grade: true, classTeacher: true, _count: { select: { enrolments: true } } },
      orderBy: [{ grade: { level: "asc" } }, { name: "asc" }],
    }),
    db.term.findMany({ where: { academicYear: { year } } }),
    db.$queryRaw<{ classId: string; number: number; n: bigint }[]>`
      SELECT e."classId", t."number", count(*) AS n
      FROM "ExamMark" m
      JOIN "Enrolment" e ON e.id = m."enrolmentId"
      JOIN "Term" t ON t.id = m."termId"
      JOIN "AcademicYear" y ON y.id = t."academicYearId"
      WHERE y."year" = ${year}
      GROUP BY e."classId", t."number"`,
  ]);
  const entered = new Map(counts.map((c) => [`${c.classId}|${c.number}`, Number(c.n)]));
  const locked = (n: number) => !!terms.find((t) => t.number === n)?.marksLockedAt;

  return (
    <>
      <Topbar title="Term Exams" subtitle="Marks entry, ranks, averages and progress reports" />
      <PageBody>
        <Card>
          <form method="get" className="flex items-end gap-3">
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
            {can(user.role, "admin.import") && (
              <Link href="/exams/import" className="ml-auto text-sm font-semibold text-navy underline">
                Import past marks from Excel
              </Link>
            )}
          </form>
        </Card>

        {canLock && (
          <Card title={`Lock marks for ${year}`} subtitle="Once locked, nobody can change that term's marks until you unlock it. Every lock, unlock and later edit is logged.">
            <div className="grid gap-4 md:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="rounded-xl border border-line p-4">
                  <p className="mb-2 flex items-center gap-2 font-semibold">
                    Term {n} {locked(n) ? <Pill tone="amber">Locked</Pill> : <Pill tone="green">Open</Pill>}
                  </p>
                  {locked(n) ? (
                    <ActionForm action={unlockTerm} submitLabel="Unlock" variant="secondary">
                      <input type="hidden" name="year" value={year} />
                      <input type="hidden" name="term" value={n} />
                      <Field label="Reason for unlocking" name={`reason${n}`}>
                        <input id={`reason${n}`} name="reason" className={inputClass} required minLength={3} />
                      </Field>
                    </ActionForm>
                  ) : (
                    <ActionForm action={lockTerm} submitLabel="Lock term" variant="danger" confirm={`Lock term ${n} marks for ${year}?`}>
                      <input type="hidden" name="year" value={year} />
                      <input type="hidden" name="term" value={n} />
                    </ActionForm>
                  )}
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card title={`Classes in ${year}`} subtitle={user.role === "CLASS_TEACHER" ? "Your classes" : "Choose a class and term to enter or view marks"}>
          <Table head={["Class", "Class teacher", "Students", "Term 1", "Term 2", "Term 3", "Progress"]}>
            {classes.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold">
                  {c.grade.level}-{c.name}
                </td>
                <td>{c.classTeacher?.nameWithInitials ?? c.classTeacher?.fullName ?? "—"}</td>
                <td>{c._count.enrolments}</td>
                {[1, 2, 3].map((n) => (
                  <td key={n}>
                    <Link href={`/exams/${c.id}/${n}`} className="font-semibold text-navy hover:underline">
                      {(entered.get(`${c.id}|${n}`) ?? 0).toLocaleString("en-GB")} marks
                    </Link>
                    {locked(n) && <span className="ml-1 text-xs text-warn">🔒</span>}
                  </td>
                ))}
                <td>
                  <Link href={`/exams/${c.id}/progress`} className="text-navy underline">
                    View
                  </Link>
                </td>
              </tr>
            ))}
            {classes.length === 0 && (
              <tr>
                <td colSpan={7} className="text-muted">
                  No classes for {year}.
                </td>
              </tr>
            )}
          </Table>
        </Card>
      </PageBody>
    </>
  );
}
