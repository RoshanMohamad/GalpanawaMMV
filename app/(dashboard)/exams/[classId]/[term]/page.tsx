import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody, Topbar } from "@/components/shell/Topbar";
import { Card, Pill, Table, buttonClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { cellText, loadClassTerm } from "@/lib/exams/sheet";
import { ordinal } from "@/lib/domain/ranking";
import { ExamTabs } from "../../ExamTabs";
import { MarksGrid } from "./MarksGrid";

export const metadata: Metadata = { title: "Term marks" };

export default async function ClassTermPage({ params, searchParams }: PageProps<"/exams/[classId]/[term]">) {
  const user = await requireCapability("marks.enter");
  const { classId, term } = await params;
  const sp = await searchParams;
  const results = sp.view === "results";
  const data = await loadClassTerm({ user, classId, termNumber: Number(term) });
  if (!data) notFound();
  const { sheet, subjects, students } = data;

  const initial: Record<string, string> = {};
  for (const s of students) for (const sub of s.subjectIds) initial[`${s.enrolmentId}|${sub}`] = cellText(data.cells[s.enrolmentId]?.[sub]);
  const rows = Object.fromEntries([...sheet.results].map(([id, r]) => [id, { total: r.total, average: r.average, rank: r.rank, hasAbsent: r.hasAbsent, complete: r.complete, grades: r.grades }]));
  const subjectAverages = Object.fromEntries(Object.entries(sheet.subjects).map(([id, s]) => [id, s.average]));
  const byEnrol = new Map(students.map((s) => [s.enrolmentId, s]));
  const exportBase = `/api/exams/${classId}/${data.term.number}`;

  return (
    <>
      <Topbar
        title={`${data.cls.label} · ${data.cls.year} · Term ${data.term.number}`}
        subtitle={`${students.length} students · ${subjects.length} subjects`}
        actions={data.term.locked ? <Pill tone="amber">Locked</Pill> : <Pill tone="green">Open</Pill>}
      />
      <PageBody>
        <ExamTabs classId={classId} active={`${data.term.number}-${results ? "results" : "entry"}`} />
        {subjects.length === 0 || students.length === 0 ? (
          <Card title="Nothing to enter yet">
            <p className="text-sm text-muted">
              {subjects.length === 0 ? "No subjects apply to this grade. The Principal can add them under Settings → Subjects." : "No students are placed in this class. Add them under Students."}
            </p>
          </Card>
        ) : !results ? (
          <MarksGrid
            classId={classId}
            term={data.term.number}
            locked={data.term.locked}
            canEdit={can(user.role, "marks.enter")}
            subjects={subjects}
            students={students}
            initial={initial}
            rows={rows}
            subjectAverages={subjectAverages}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <a href={`${exportBase}/pdf`} className={buttonClass("primary")}>Download PDF mark sheet</a>
              <a href={`${exportBase}/xlsx`} className={buttonClass("secondary")}>Download Excel</a>
              {sheet.incomplete > 0 && <Pill tone="amber">{sheet.incomplete} students have blank cells — ranks are provisional</Pill>}
            </div>

            <Card title="Top three" className="print:break-inside-avoid">
              <div className="flex flex-wrap gap-4">
                {sheet.order.slice(0, 3).filter((id) => sheet.results.get(id)?.rank).map((id) => {
                  const r = sheet.results.get(id)!;
                  return (
                    <div key={id} className="min-w-52 rounded-xl border border-line p-4">
                      <p className="text-2xl font-bold text-brand-green">{ordinal(r.rank!)}</p>
                      <p className="font-semibold">{byEnrol.get(id)?.fullName}</p>
                      <p className="text-xs text-muted">Total {r.total} · Average {r.average}</p>
                    </div>
                  );
                })}
                {sheet.order.every((id) => !sheet.results.get(id)?.rank) && <p className="text-sm text-muted">No marks entered yet.</p>}
              </div>
            </Card>

            <Card title="Rank list">
              <Table head={["Rank", "Admission no", "Student", ...subjects.map((s) => s.code), "Total", "Average"]}>
                {sheet.order.map((id) => {
                  const r = sheet.results.get(id)!;
                  const s = byEnrol.get(id)!;
                  return (
                    <tr key={id}>
                      <td className="font-bold">{r.rank ?? "—"}</td>
                      <td className="font-mono text-xs">{s.admissionNo}</td>
                      <td className="font-medium">
                        {s.fullName} {r.hasAbsent && <Pill tone="amber">AB</Pill>}
                      </td>
                      {subjects.map((sub) => {
                        const cell = data.cells[id]?.[sub.id];
                        const sits = s.subjectIds.includes(sub.id);
                        return (
                          <td key={sub.id} className="text-center tabular-nums">
                            {!sits ? "–" : !cell ? "" : cell.absent ? "AB" : cell.mark}
                            {r.grades[sub.id] && <span className="ml-1 text-[10px] text-muted">{r.grades[sub.id]}</span>}
                          </td>
                        );
                      })}
                      <td className="font-semibold tabular-nums">{r.entered ? r.total : "—"}</td>
                      <td className="tabular-nums">{r.average ?? "—"}</td>
                    </tr>
                  );
                })}
              </Table>
            </Card>

            <Card title="Subject averages and grade distribution" subtitle="Absent students are left out. Percentages are of students who sat the subject.">
              <Table head={["Subject", "Class average", "Sat", "Absent", ...sheet.grades.map((g) => `${g} (n / %)`), "Pass rate"]}>
                {subjects.map((s) => {
                  const st = sheet.subjects[s.id];
                  return (
                    <tr key={s.id}>
                      <td className="font-medium">{s.name}</td>
                      <td className="tabular-nums">{st.average ?? "—"}</td>
                      <td>{st.sat}</td>
                      <td>{st.absent}</td>
                      {sheet.grades.map((g) => (
                        <td key={g} className="tabular-nums">
                          {st.counts[g] ?? 0} / {st.percents[g] ?? 0}%
                        </td>
                      ))}
                      <td className="font-semibold tabular-nums">{st.sat ? `${st.passRate}%` : "—"}</td>
                    </tr>
                  );
                })}
              </Table>
            </Card>
          </>
        )}
        <p className="text-xs text-muted">
          Grade bands in use for {data.cls.year}: {data.scale.map((b) => `${b.grade} ≥ ${b.minMark}`).join(", ")}. <Link href="/exams" className="underline">Back to all classes</Link>
        </p>
      </PageBody>
    </>
  );
}
