import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { removeSubject, saveSubject } from "./actions";

export const metadata: Metadata = { title: "Subjects" };

export default async function SubjectsPage() {
  await requireCapability("admin.settings");
  const subjects = await db.subject.findMany({ where: { deletedAt: null }, orderBy: [{ gradeFrom: "asc" }, { name: "asc" }] });
  return (
    <div className="flex flex-col gap-5">
      <Card title="Subjects" subtitle="Mark sheets show every subject whose grade range includes the class. Optional subjects appear only for classes where a student chose them.">
        <Table head={["Code", "Subject", "Grades", "Type", ""]}>
          {subjects.map((s) => (
            <tr key={s.id}>
              <td className="font-mono text-xs">{s.code}</td>
              <td className="font-semibold">{s.name}</td>
              <td>
                {s.gradeFrom}–{s.gradeTo}
              </td>
              <td>{s.isOptional ? <Pill tone="amber">Optional</Pill> : <Pill tone="green">Compulsory</Pill>}</td>
              <td>
                <ActionForm action={removeSubject} submitLabel="Remove" variant="danger" confirm={`Remove ${s.name}? Past marks are kept.`}>
                  <input type="hidden" name="id" value={s.id} />
                </ActionForm>
              </td>
            </tr>
          ))}
          {subjects.length === 0 && (
            <tr>
              <td colSpan={5} className="text-muted">
                No subjects yet — add them below before entering marks.
              </td>
            </tr>
          )}
        </Table>
      </Card>
      <Card title="Add or update a subject" subtitle="Using an existing code updates that subject.">
        <ActionForm action={saveSubject} submitLabel="Save subject" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-5">
            <Field label="Code" name="code">
              <input id="code" name="code" className={inputClass} required />
            </Field>
            <Field label="Name" name="name">
              <input id="name" name="name" className={inputClass} required />
            </Field>
            <Field label="From grade" name="gradeFrom">
              <input id="gradeFrom" name="gradeFrom" type="number" min={1} max={13} defaultValue={1} className={inputClass} required />
            </Field>
            <Field label="To grade" name="gradeTo">
              <input id="gradeTo" name="gradeTo" type="number" min={1} max={13} defaultValue={13} className={inputClass} required />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2.5 text-sm">
              <input type="checkbox" name="isOptional" /> Optional
            </label>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
