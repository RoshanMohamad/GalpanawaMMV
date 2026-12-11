import type { Metadata } from "next";
import { Alert, Card, Pill, StatCard, Table } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { examYears, loadScholarship } from "@/lib/national/queries";
import { DeleteButton, ExportLink, PassPill, StudentLink, YearForm } from "./Common";

export const metadata: Metadata = { title: "Grade 5 Scholarship" };

/** R-21: index number, marks, district cut-off comparison, pass/fail and class pass %. */
export default async function ScholarshipPage({ searchParams }: PageProps<"/national-exams">) {
  const user = await requireCapability("nationalExams.view");
  const sp = await searchParams;
  const years = await examYears();
  const year = Number(typeof sp.year === "string" ? sp.year : years[0]) || years[0] || new Date().getFullYear();
  const yearList = years.length ? years : [year];
  const d = await loadScholarship(user, year);
  const edit = can(user.role, "nationalExams.edit");

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <YearForm years={yearList} year={year} />
      </Card>
      {d.list.length === 0 ? (
        <Alert tone="amber">No Scholarship results for {year}.{edit ? " Add them under Enter / import results." : ""}</Alert>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard title="Candidates" value={d.summary.candidates} note={`Highest ${d.summary.highest ?? "—"} · average ${d.summary.average ?? "—"}`} />
            <StatCard title="Passed" value={d.summary.passed} note="At or above the cut-off" tone="green" />
            <StatCard title="School pass rate" value={d.summary.passPercent == null ? "—" : `${d.summary.passPercent}%`} note={`${d.summary.judged} with a cut-off`} tone={d.summary.passPercent != null && d.summary.passPercent < 50 ? "amber" : "green"} />
            <StatCard title="Missing cut-off" value={d.summary.noCutoff} tone={d.summary.noCutoff ? "amber" : "muted"} note="Add under Settings" />
          </div>
          {d.missingCutoffs.length > 0 && <Alert tone="amber">No cut-off is set for {d.missingCutoffs.join(", ")} in {year}. Those candidates are not counted as pass or fail. Add them under Settings › Scholarship cut-offs.</Alert>}
          <Card title="Pass rate by class" subtitle="Class the student was in during the exam year">
            <Table head={["Class", "Candidates", "With cut-off", "Passed", "Pass %"]}>
              {d.classes.map((c) => (
                <tr key={c.name}>
                  <td className="font-semibold">{c.name}</td>
                  <td>{c.total}</td>
                  <td>{c.judged}</td>
                  <td>{c.passed}</td>
                  <td>
                    <PassPill v={c.passPercent} />
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title={`Results ${year}`} actions={<ExportLink query={`kind=scholarship&year=${year}`} />}>
            <Table head={["Index no", "Student", "Class", "Marks /200", "District", "Cut-off", "Result", ""]}>
              {d.list.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-xs">{r.indexNo}</td>
                  <td>
                    <StudentLink id={r.studentId} name={r.name} />
                  </td>
                  <td>{r.className ?? "—"}</td>
                  <td className="font-semibold">{r.total}</td>
                  <td>
                    {r.district} <span className="text-xs text-muted">({r.medium.toLowerCase()})</span>
                  </td>
                  <td>{r.cutoff ?? "—"}</td>
                  <td>{r.outcome === "PASS" ? <Pill tone="green">Pass</Pill> : r.outcome === "BELOW" ? <Pill tone="red">Below cut-off</Pill> : <Pill tone="muted">No cut-off</Pill>}</td>
                  <td>{edit && <DeleteButton kind="scholarship" id={r.id} />}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
