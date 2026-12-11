import type { Metadata } from "next";
import { Alert, Card, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { loadTrends } from "@/lib/national/queries";
import { ExportLink } from "../Common";

export const metadata: Metadata = { title: "National exam trends" };

function Bar({ v }: { v: number | null }) {
  if (v == null) return <span className="text-muted">—</span>;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full bg-page">
        <div className="h-full rounded-full bg-brand-green" style={{ width: `${Math.min(v, 100)}%` }} />
      </div>
      <span className="w-12 text-xs tabular-nums">{v}%</span>
    </div>
  );
}

/** R-24: the same figures year after year, from 2010. */
export default async function TrendsPage({ searchParams }: PageProps<"/national-exams/trends">) {
  const user = await requireCapability("nationalExams.view");
  const sp = await searchParams;
  const subject = typeof sp.subject === "string" ? sp.subject : "";
  const { rows, subjects } = await loadTrends(user, subject || undefined);
  if (rows.length === 0) return <Alert tone="amber">No national exam results have been entered yet.</Alert>;
  return (
    <div className="flex flex-col gap-5">
      <Card title="Pass rates by exam year" subtitle="Scholarship: passed against the cut-off. O/L: qualified for A/L under that year's rule. A/L: university eligible (of those recorded)." actions={<ExportLink query={`kind=trends${subject ? `&subject=${encodeURIComponent(subject)}` : ""}`} />}>
        <Table head={["Year", "Scholarship candidates", "Scholarship pass %", "O/L candidates", "O/L qualified %", "A/L candidates", "A/L eligible %"]}>
          {[...rows].reverse().map((r) => (
            <tr key={r.year}>
              <td className="font-semibold">{r.year}</td>
              <td>{r.scholarship.candidates || "—"}</td>
              <td>
                <Bar v={r.scholarship.passPercent} />
              </td>
              <td>{r.ol.candidates || "—"}</td>
              <td>
                <Bar v={r.ol.percent} />
              </td>
              <td>{r.al.candidates || "—"}</td>
              <td>
                <Bar v={r.al.percent} />
              </td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="One subject over the years" subtitle="School pass rate (A, B, C, S) for the subject you choose">
        <form method="get" className="mb-4 flex items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Subject
            <select name="subject" defaultValue={subject} className={inputClass}>
              <option value="">Choose…</option>
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
        </form>
        {subject ? (
          <Table head={["Year", "O/L sat", "O/L pass %", "A/L sat", "A/L pass %"]}>
            {[...rows].reverse().filter((r) => r.olSubject || r.alSubject).map((r) => (
              <tr key={r.year}>
                <td className="font-semibold">{r.year}</td>
                <td>{r.olSubject?.sat ?? "—"}</td>
                <td>
                  <Bar v={r.olSubject?.percent ?? null} />
                </td>
                <td>{r.alSubject?.sat ?? "—"}</td>
                <td>
                  <Bar v={r.alSubject?.percent ?? null} />
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-sm text-muted">Choose a subject to see its pass rate each year.</p>
        )}
      </Card>
    </div>
  );
}
