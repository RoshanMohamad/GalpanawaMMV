import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { savePeriodConfig } from "../actions";

export const metadata: Metadata = { title: "Periods & timetable" };

export default async function PeriodsPage() {
  await requireCapability("admin.settings");
  const rows = await db.periodConfig.findMany({ orderBy: [{ effectiveFromYear: "desc" }, { gradeFrom: "asc" }] });

  return (
    <div className="flex flex-col gap-5">
      <Card title="Periods & timetable" subtitle="Days and periods per grade group — used for timetables and teacher load" actions={<Pill tone="amber">⚠ Confirm with Principal</Pill>}>
        <Table head={["From year", "Grades", "Days / week", "Periods / day", "Periods / week"]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.effectiveFromYear}</td>
              <td className="font-semibold">
                {r.gradeFrom} – {r.gradeTo}
              </td>
              <td>{r.daysPerWeek}</td>
              <td>{r.periodsPerDay}</td>
              <td className="font-semibold">{r.daysPerWeek * r.periodsPerDay}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="text-muted">
                Nothing saved yet.
              </td>
            </tr>
          )}
        </Table>
      </Card>
      <Card title="Add or change a grade group" subtitle="Saving the same year and starting grade replaces that row">
        <ActionForm action={savePeriodConfig} submitLabel="Save periods">
          <div className="grid gap-4 sm:grid-cols-5">
            <Num name="effectiveFromYear" label="From year" min={2010} max={2040} value={2026} />
            <Num name="gradeFrom" label="From grade" min={1} max={13} value={6} />
            <Num name="gradeTo" label="To grade" min={1} max={13} value={13} />
            <Num name="daysPerWeek" label="Days / week" min={1} max={6} value={5} />
            <Num name="periodsPerDay" label="Periods / day" min={1} max={12} value={8} />
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}

function Num({ name, label, min, max, value }: { name: string; label: string; min: number; max: number; value: number }) {
  return (
    <Field label={label} name={name}>
      <input id={name} name={name} type="number" min={min} max={max} defaultValue={value} className={inputClass} required />
    </Field>
  );
}
