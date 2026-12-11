import type { Metadata } from "next";
import { Alert, Card, Pill, StatCard, Table } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { OL_GRADES } from "@/lib/domain/nationalExams";
import { examYears, loadOL } from "@/lib/national/queries";
import { DeleteButton, ExportLink, GradePills, PassPill, StudentLink, YearForm } from "../Common";

export const metadata: Metadata = { title: "G.C.E. O/L" };

/** R-22: index number, subject grades, A/L qualification status and subject-wise school pass rate. */
export default async function OLPage({ searchParams }: PageProps<"/national-exams/ol">) {
  const user = await requireCapability("nationalExams.view");
  const sp = await searchParams;
  const years = await examYears();
  const year = Number(typeof sp.year === "string" ? sp.year : years[0]) || years[0] || new Date().getFullYear();
  const d = await loadOL(user, year);
  const edit = can(user.role, "nationalExams.edit");

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <YearForm years={years.length ? years : [year]} year={year} />
      </Card>
      {d.list.length === 0 ? (
        <Alert tone="amber">No O/L results for {year}.{edit ? " Add them under Enter / import results." : ""}</Alert>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard title="Candidates" value={d.summary.candidates} />
            <StatCard title="Qualified for A/L" value={d.summary.qualified} tone="green" />
            <StatCard title="Qualification rate" value={d.summary.percent == null ? "—" : `${d.summary.percent}%`} tone={d.summary.percent != null && d.summary.percent < 50 ? "amber" : "green"} />
            <StatCard title="Rule applied" value={`${d.rule.minPasses} passes`} note={`${d.rule.minCredits} credits${d.rule.requireFirstLanguage ? " · first language" : ""}${d.rule.requireMathematics ? " · maths" : ""}`} />
          </div>
          {d.ruleIsDefault && <Alert tone="amber">No A/L qualification rule is saved for {year} or earlier, so the default (6 passes, 3 credits, first language and Mathematics) is used. Confirm it under Settings › O/L rule.</Alert>}
          <Card title="Subject-wise school pass rate" subtitle="Passes are A, B, C or S; W is a fail">
            <Table head={["Subject", "Sat", ...OL_GRADES, "Pass %"]}>
              {d.subjects.map((s) => (
                <tr key={s.subject}>
                  <td className="font-semibold">{s.subject}</td>
                  <td>{s.sat}</td>
                  {OL_GRADES.map((g) => (
                    <td key={g}>{s.counts[g] ?? 0}</td>
                  ))}
                  <td>
                    <PassPill v={s.passPercent} />
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Qualification by class">
            <Table head={["Class", "Candidates", "Qualified", "Rate"]}>
              {d.classes.map((c) => (
                <tr key={c.name}>
                  <td className="font-semibold">{c.name}</td>
                  <td>{c.total}</td>
                  <td>{c.qualified}</td>
                  <td>
                    <PassPill v={c.percent} />
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title={`Results ${year}`} actions={<ExportLink query={`kind=ol&year=${year}`} />}>
            <Table head={["Index no", "Student", "Class", "Grades", "A/L qualification", ""]}>
              {d.list.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-xs">
                    {r.indexNo}
                    {r.attempt > 1 && <span className="ml-1 text-muted">(attempt {r.attempt})</span>}
                  </td>
                  <td>
                    <StudentLink id={r.studentId} name={r.name} />
                  </td>
                  <td>{r.className ?? "—"}</td>
                  <td>
                    <GradePills grades={r.grades} />
                  </td>
                  <td>
                    {r.q.qualified ? <Pill tone="green">Qualified</Pill> : <Pill tone="red">Not qualified</Pill>}
                    <p className="mt-0.5 text-[11px] text-muted">
                      {r.q.passes} passes, {r.q.credits} credits{r.q.reasons.length ? ` — ${r.q.reasons.join("; ")}` : ""}
                    </p>
                  </td>
                  <td>{edit && <DeleteButton kind="ol" id={r.id} />}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
