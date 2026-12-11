import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { DEFAULT_GRADE_SCALE } from "@/lib/domain/grading";
import { saveGradeScale } from "../actions";

export const metadata: Metadata = { title: "Grade bands" };

export default async function GradeBandsPage() {
  await requireCapability("admin.settings");
  const rows = await db.gradeScale.findMany({ orderBy: [{ effectiveFromYear: "desc" }, { minMark: "desc" }] });
  const years = [...new Set(rows.map((r) => r.effectiveFromYear))];
  const latestYear = years[0];
  const latest = latestYear ? rows.filter((r) => r.effectiveFromYear === latestYear) : DEFAULT_GRADE_SCALE.map((b) => ({ ...b }));
  const min = (g: string) => latest.find((b) => b.grade === g)?.minMark ?? DEFAULT_GRADE_SCALE.find((b) => b.grade === g)!.minMark;

  return (
    <div className="flex flex-col gap-5">
      <Card
        title="Term-exam grade bands"
        subtitle="Versioned by year — old results keep the scale that was in use at the time"
        actions={<Pill tone="amber">⚠ Confirm with Principal</Pill>}
      >
        {years.length === 0 ? (
          <p className="text-sm text-muted">No scale saved yet. The default (A ≥ 75, B ≥ 65, C ≥ 50, S ≥ 35) is used until you save one.</p>
        ) : (
          <Table head={["In use from", "A", "B", "C", "S", "W"]}>
            {years.map((y) => {
              const bands = rows.filter((r) => r.effectiveFromYear === y);
              const g = (x: string) => bands.find((b) => b.grade === x)?.minMark;
              return (
                <tr key={y}>
                  <td className="font-semibold">{y}</td>
                  <td>≥ {g("A")}</td>
                  <td>≥ {g("B")}</td>
                  <td>≥ {g("C")}</td>
                  <td>≥ {g("S")}</td>
                  <td>below {g("S")}</td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      <Card title="Save a scale" subtitle="Enter the year it takes effect. Saving an existing year replaces that year’s bands.">
        <ActionForm action={saveGradeScale} submitLabel="Save grade bands">
          <div className="grid gap-4 sm:grid-cols-5">
            <Field label="In use from year" name="effectiveFromYear">
              <input id="effectiveFromYear" name="effectiveFromYear" type="number" min={2010} max={2040} defaultValue={latestYear ?? 2010} className={inputClass} required />
            </Field>
            {(["A", "B", "C", "S"] as const).map((g) => (
              <Field key={g} label={`${g} — minimum mark`} name={g}>
                <input id={g} name={g} type="number" min={1} max={100} defaultValue={min(g)} className={inputClass} required />
              </Field>
            ))}
          </div>
          <p className="text-xs text-muted">W is everything below the S minimum. Marks are out of 100.</p>
        </ActionForm>
      </Card>
    </div>
  );
}
