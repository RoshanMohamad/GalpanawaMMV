import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { currentYear, listClassOptions } from "@/lib/registry/queries";
import { createStudent } from "../actions";
import { StudentFields } from "../StudentFields";

export const metadata: Metadata = { title: "Add student" };

export default async function NewStudentPage() {
  await requireCapability("registry.edit");
  const cur = await currentYear();
  const classes = await listClassOptions(cur ? { academicYear: { year: cur.year } } : {});

  return (
    <Card title="Add a student" subtitle="Admission number is the main identifier. Class is stored per year, so promotions keep the full history.">
      <ActionForm action={createStudent} submitLabel="Save student">
        <StudentFields />
        <h3 className="mt-2 text-sm font-semibold">Class in {cur?.year ?? "the current year"} (optional)</h3>
        <Field label="Class" name="classId" hint={classes.length === 0 ? "No classes yet — create them under Classes first." : undefined}>
          <select id="classId" name="classId" defaultValue="" className={inputClass}>
            <option value="">Not placed yet</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <h3 className="mt-2 text-sm font-semibold">Main guardian (optional — more can be added later)</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name" name="guardianName">
            <input id="guardianName" name="guardianName" className={inputClass} />
          </Field>
          <Field label="Relationship" name="guardianRelationship">
            <input id="guardianRelationship" name="guardianRelationship" placeholder="Father, Mother…" className={inputClass} />
          </Field>
          <Field label="Phone" name="guardianPhone">
            <input id="guardianPhone" name="guardianPhone" inputMode="tel" className={inputClass} />
          </Field>
        </div>
      </ActionForm>
    </Card>
  );
}
