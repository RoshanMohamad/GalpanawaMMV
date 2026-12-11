import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody, Topbar } from "@/components/shell/Topbar";
import { Card, Pill, Table, buttonClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { loadClassTerm } from "@/lib/exams/sheet";
import { buildProgress, latestTerm, needsSupport, topAchievers, type SheetResult } from "@/lib/domain/termSheet";
import { ExamTabs } from "../../ExamTabs";

export const metadata: Metadata = { title: "Term progress" };

/** R-20: Term 1 → 2 → 3 progress, top achievers, and students who need remedial support. */
export default async function ProgressPage({ params }: PageProps<"/exams/[classId]/progress">) {
  const user = await requireCapability("marks.enter");
  const { classId } = await params;
  const [t1, t2, t3] = await Promise.all([1, 2, 3].map((n) => loadClassTerm({ user, classId, termNumber: n })));
  const base = t1 ?? t2 ?? t3;
  if (!base) notFound();
  const sheets: Partial<Record<1 | 2 | 3, SheetResult>> = {};
  if (t1) sheets[1] = t1.sheet;
  if (t2) sheets[2] = t2.sheet;
  if (t3) sheets[3] = t3.sheet;
  const latest = latestTerm(sheets);
  const people = new Map(base.students.map((s) => [s.enrolmentId, s]));
  const subjectName = new Map(base.subjects.map((s) => [s.id, s.name]));
  const progress = buildProgress(base.students.map((s) => s.enrolmentId), sheets);
  const top = latest ? topAchievers(sheets[latest]!, 5) : [];
  const support = latest ? needsSupport(sheets[latest]!) : [];

  const arrow = (n: number | null) => (n === null ? "" : n > 0 ? `▲ ${n}` : n < 0 ? `▼ ${-n}` : "–");
  const tone = (n: number | null) => (n === null ? "" : n > 0 ? "text-brand-green" : n < 0 ? "text-danger" : "text-muted");

  return (
    <>
      <Topbar title={`${base.cls.label} · ${base.cls.year} · Progress`} subtitle={latest ? `Latest results: Term ${latest}` : "No marks entered yet"} />
      <PageBody>
        <ExamTabs classId={classId} active="progress" />
        {!latest ? (
          <Card title="No results yet">
            <p className="text-sm text-muted">Enter marks for at least one term to see progress.</p>
          </Card>
        ) : (
          <>
            <div className="grid gap-5 lg:grid-cols-2">
              <Card title={`Top achievers — Term ${latest}`}>
                <ol className="space-y-2 text-sm">
                  {top.map((id) => (
                    <li key={id} className="flex items-center gap-3">
                      <span className="w-8 text-lg font-bold text-brand-green">{sheets[latest]!.results.get(id)!.rank}</span>
                      <span className="flex-1 font-medium">{people.get(id)?.fullName}</span>
                      <span className="tabular-nums text-muted">avg {sheets[latest]!.results.get(id)!.average}</span>
                    </li>
                  ))}
                </ol>
              </Card>
              <Card title={`Needs remedial support — Term ${latest}`} subtitle="Graded W in one or more subjects">
                {support.length === 0 ? (
                  <p className="text-sm text-muted">Nobody is below the pass mark in any subject.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {support.map((id) => {
                      const r = sheets[latest]!.results.get(id)!;
                      return (
                        <li key={id}>
                          <span className="font-medium">{people.get(id)?.fullName}</span> <Pill tone="red">{r.failedSubjects.length} subject{r.failedSubjects.length > 1 ? "s" : ""}</Pill>
                          <p className="text-xs text-muted">{r.failedSubjects.map((s) => subjectName.get(s)).join(", ")}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </div>

            <Card title="Three-term progress" subtitle="Change compares the last two terms with marks. ▲ means moved up the class order.">
              <Table head={["Student", "T1 avg / rank", "T2 avg / rank", "T3 avg / rank", "Rank change", "Avg change", "Report card"]}>
                {progress
                  .sort((a, b) => (a.terms[latest]?.rank ?? 9999) - (b.terms[latest]?.rank ?? 9999))
                  .map((p) => (
                    <tr key={p.id}>
                      <td className="font-medium">{people.get(p.id)?.fullName}</td>
                      {([1, 2, 3] as const).map((n) => (
                        <td key={n} className="tabular-nums">
                          {p.terms[n] ? `${p.terms[n]!.average ?? "—"} / ${p.terms[n]!.rank ?? "—"}` : "—"}
                        </td>
                      ))}
                      <td className={`font-semibold ${tone(p.rankChange)}`}>{arrow(p.rankChange)}</td>
                      <td className={`font-semibold ${tone(p.averageChange)}`}>{p.averageChange === null ? "" : p.averageChange > 0 ? `+${p.averageChange}` : p.averageChange}</td>
                      <td>
                        <a href={`/api/exams/report-card/${p.id}`} className="text-navy underline">
                          PDF
                        </a>
                      </td>
                    </tr>
                  ))}
              </Table>
            </Card>
          </>
        )}
        <Link href="/exams" className={buttonClass("secondary") + " self-start"}>
          ‹ All classes
        </Link>
      </PageBody>
    </>
  );
}
