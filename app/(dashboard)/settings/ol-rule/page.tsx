import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { saveOlRule } from "../actions";

export const metadata: Metadata = { title: "O/L qualification rule" };

export default async function OlRulePage() {
  await requireCapability("admin.settings");
  const rules = await db.oLQualificationRule.findMany({ orderBy: { effectiveFromYear: "desc" } });
  const latest = rules[0];

  return (
    <div className="flex flex-col gap-5">
      <Card title="O/L → A/L qualification rule" subtitle="Stored per exam year because the rule changes over time" actions={<Pill tone="amber">⚠ Confirm with Principal</Pill>}>
        <Table head={["From year", "Passes", "Credit passes (C or better)", "First language", "Mathematics", "Notes"]}>
          {rules.map((r) => (
            <tr key={r.id}>
              <td className="font-semibold">{r.effectiveFromYear}</td>
              <td>{r.minPasses}</td>
              <td>{r.minCredits}</td>
              <td>{r.requireFirstLanguage ? "Must pass" : "—"}</td>
              <td>{r.requireMathematics ? "Must pass" : "—"}</td>
              <td className="text-xs text-muted">{r.notes}</td>
            </tr>
          ))}
          {rules.length === 0 && (
            <tr>
              <td colSpan={6} className="text-muted">
                No rule saved yet.
              </td>
            </tr>
          )}
        </Table>
      </Card>
      <Card title="Save a rule" subtitle="Saving an existing year replaces it">
        <ActionForm action={saveOlRule} submitLabel="Save rule">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="From exam year" name="effectiveFromYear">
              <input id="effectiveFromYear" name="effectiveFromYear" type="number" min={2010} max={2040} defaultValue={latest?.effectiveFromYear ?? 2010} className={inputClass} required />
            </Field>
            <Field label="Passes needed (one sitting)" name="minPasses">
              <input id="minPasses" name="minPasses" type="number" min={1} max={9} defaultValue={latest?.minPasses ?? 6} className={inputClass} required />
            </Field>
            <Field label="Credit passes needed" name="minCredits">
              <input id="minCredits" name="minCredits" type="number" min={0} max={9} defaultValue={latest?.minCredits ?? 3} className={inputClass} required />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="requireFirstLanguage" defaultChecked={latest?.requireFirstLanguage ?? true} className="h-4 w-4 accent-brand-green" />
            First language must be passed
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="requireMathematics" defaultChecked={latest?.requireMathematics ?? true} className="h-4 w-4 accent-brand-green" />
            Mathematics must be passed
          </label>
          <Field label="Notes (optional)" name="notes">
            <input id="notes" name="notes" maxLength={300} defaultValue={latest?.notes ?? ""} className={inputClass} />
          </Field>
        </ActionForm>
      </Card>
    </div>
  );
}
