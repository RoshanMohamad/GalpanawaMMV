import type { Metadata } from "next";
import { Alert, Card, Pill, StatCard, Table } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { AL_GRADES } from "@/lib/domain/nationalExams";
import { examYears, loadAL } from "@/lib/national/queries";
import { DeleteButton, ExportLink, GradePills, PassPill, StudentLink, YearForm } from "../Common";

export const metadata: Metadata = { title: "G.C.E. A/L" };

/** R-23: index number, stream, subject grades, Z-score, district/island rank and university eligibility (all imported). */
export default async function ALPage({ searchParams }: PageProps<"/national-exams/al">) {
  const user = await requireCapability("nationalExams.view");
  const sp = await searchParams;
  const years = await examYears();
  const year = Number(typeof sp.year === "string" ? sp.year : years[0]) || years[0] || new Date().getFullYear();
  const d = await loadAL(user, year);
  const edit = can(user.role, "nationalExams.edit");

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <YearForm years={years.length ? years : [year]} year={year} />
      </Card>
      {d.list.length === 0 ? (
        <Alert tone="amber">No A/L results for {year}.{edit ? " Add them under Enter / import results." : ""}</Alert>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard title="Candidates" value={d.list.length} note={d.streams.map((s) => `${s.name} ${s.n}`).join(" · ")} />
            <StatCard title="University eligible" value={d.eligibility.eligible} tone="green" note={`${d.eligibility.notEligible} not eligible`} />
            <StatCard title="Eligibility rate" value={d.eligibility.percent == null ? "—" : `${d.eligibility.percent}%`} note="Of those recorded" />
            <StatCard title="Not recorded" value={d.eligibility.unknown} tone={d.eligibility.unknown ? "amber" : "muted"} note="Eligibility not entered" />
          </div>
          <Card title="Subject-wise school pass rate" subtitle="Passes are A, B, C or S; F is a fail">
            <Table head={["Subject", "Sat", ...AL_GRADES, "Pass %"]}>
              {d.subjects.map((s) => (
                <tr key={s.subject}>
                  <td className="font-semibold">{s.subject}</td>
                  <td>{s.sat}</td>
                  {AL_GRADES.map((g) => (
                    <td key={g}>{s.counts[g] ?? 0}</td>
                  ))}
                  <td>
                    <PassPill v={s.passPercent} />
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title={`Results ${year}`} subtitle="Z-score and ranks come from the official results; they are never calculated here" actions={<ExportLink query={`kind=al&year=${year}`} />}>
            <Table head={["Index no", "Student", "Stream", "Grades", "Z-score", "District rank", "Island rank", "University", ""]}>
              {d.list.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-xs">{r.indexNo}</td>
                  <td>
                    <StudentLink id={r.studentId} name={r.name} />
                  </td>
                  <td>{r.stream}</td>
                  <td>
                    <GradePills grades={r.grades} />
                  </td>
                  <td>{r.zScore == null ? "—" : r.zScore.toFixed(4)}</td>
                  <td>{r.districtRank ?? "—"}</td>
                  <td>{r.islandRank ?? "—"}</td>
                  <td>
                    {r.eligible === true ? <Pill tone="green">Eligible</Pill> : r.eligible === false ? <Pill tone="red">Not eligible</Pill> : <Pill tone="muted">Not recorded</Pill>}
                    {r.notes && <p className="mt-0.5 text-[11px] text-muted">{r.notes}</p>}
                  </td>
                  <td>{edit && <DeleteButton kind="al" id={r.id} />}</td>
                </tr>
              ))}
            </Table>
          </Card>
        </>
      )}
    </div>
  );
}
