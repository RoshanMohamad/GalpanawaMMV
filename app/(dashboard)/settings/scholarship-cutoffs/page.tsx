import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { MEDIUMS } from "@/lib/validation/settings";
import { saveCutoff } from "../actions";

export const metadata: Metadata = { title: "Scholarship cut-offs" };

const MEDIUM_LABEL: Record<(typeof MEDIUMS)[number], string> = { TAMIL: "Tamil", SINHALA: "Sinhala", ENGLISH: "English" };

export default async function CutoffsPage() {
  await requireCapability("admin.settings");
  const rows = await db.scholarshipCutoff.findMany({ orderBy: [{ year: "desc" }, { district: "asc" }, { medium: "asc" }] });

  return (
    <div className="flex flex-col gap-5">
      <Card title="Grade 5 Scholarship cut-offs" subtitle="Year · district · medium · cut-off, from the official gazette. Pass/fail is recalculated from these.">
        <Table head={["Year", "District", "Medium", "Cut-off (out of 200)"]}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="font-semibold">{r.year}</td>
              <td>{r.district}</td>
              <td>{MEDIUM_LABEL[r.medium]}</td>
              <td className="font-semibold">{r.cutoff}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="text-muted">
                No cut-offs entered yet.
              </td>
            </tr>
          )}
        </Table>
      </Card>
      <Card title="Add or change a cut-off" subtitle="Saving an existing year, district and medium replaces its cut-off">
        <ActionForm action={saveCutoff} submitLabel="Save cut-off">
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Exam year" name="year">
              <input id="year" name="year" type="number" min={2010} max={2040} defaultValue={2026} className={inputClass} required />
            </Field>
            <Field label="District" name="district">
              <input id="district" name="district" defaultValue="Kegalle" className={inputClass} required />
            </Field>
            <Field label="Medium" name="medium">
              <select id="medium" name="medium" defaultValue="TAMIL" className={inputClass}>
                {MEDIUMS.map((m) => (
                  <option key={m} value={m}>
                    {MEDIUM_LABEL[m]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Cut-off mark" name="cutoff">
              <input id="cutoff" name="cutoff" type="number" min={1} max={200} className={inputClass} required />
            </Field>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
