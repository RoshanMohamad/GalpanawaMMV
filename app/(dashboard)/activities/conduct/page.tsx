import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { todayIso } from "@/lib/domain/calendar";
import { formatDate } from "@/lib/domain/dates";
import { studentScope } from "@/lib/registry/scope";
import { addConduct, removeConduct } from "../actions";

export const metadata: Metadata = { title: "Conduct remarks" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** R-30: positive and discipline remarks. Sensitive, so Class Teachers only see their own class. */
export default async function ConductPage({ searchParams }: PageProps<"/activities/conduct">) {
  const user = await requireCapability("records.view");
  const sp = await searchParams;
  const kind = ["POSITIVE", "DISCIPLINE"].find((k) => k === str(sp.kind)) as "POSITIVE" | "DISCIPLINE" | undefined;
  const adm = str(sp.admissionNo).trim();
  const rows = await db.conductNote.findMany({
    where: { deletedAt: null, ...(kind ? { kind } : {}), student: { deletedAt: null, ...(adm ? { admissionNo: adm } : {}), ...studentScope(user) } },
    include: { student: true },
    orderBy: { date: "desc" },
    take: 200,
  });
  const authors = new Map((await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.recordedById))] } }, select: { id: true, displayName: true } })).map((u) => [u.id, u.displayName]));
  const edit = can(user.role, "activities.edit");

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Admission number
            <input name="admissionNo" defaultValue={adm} className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Type
            <select name="kind" defaultValue={kind ?? ""} className={inputClass}>
              <option value="">All</option>
              <option value="POSITIVE">Positive</option>
              <option value="DISCIPLINE">Discipline</option>
            </select>
          </label>
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
        </form>
      </Card>
      <Card title="Conduct remarks" subtitle="Most recent first. Removing a note keeps it in the audit trail.">
        <Table head={["Date", "Type", "Student", "Note", "Recorded by", ""]}>
          {rows.map((n) => (
            <tr key={n.id}>
              <td>{formatDate(n.date)}</td>
              <td>{n.kind === "POSITIVE" ? <Pill tone="green">Positive</Pill> : <Pill tone="red">Discipline</Pill>}</td>
              <td>
                <Link href={`/students/${n.studentId}`} className="text-navy hover:underline">
                  {n.student.fullName}
                </Link>{" "}
                <span className="font-mono text-[11px] text-muted">{n.student.admissionNo}</span>
              </td>
              <td className="max-w-md">{n.note}</td>
              <td>{authors.get(n.recordedById) ?? "—"}</td>
              <td>
                {edit && (user.role !== "CLASS_TEACHER" || n.recordedById === user.id) && (
                  <ActionForm action={removeConduct} submitLabel="Remove" variant="danger" confirm="Remove this note?">
                    <input type="hidden" name="id" value={n.id} />
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="text-muted">
                No conduct remarks.
              </td>
            </tr>
          )}
        </Table>
      </Card>
      {edit && (
        <Card title="Add a remark" subtitle={user.role === "CLASS_TEACHER" ? "For students in your own class" : undefined}>
          <ActionForm action={addConduct} submitLabel="Save remark" resetOnSuccess>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Admission number" name="admissionNo">
                <input name="admissionNo" required className={inputClass} />
              </Field>
              <Field label="Date" name="date">
                <input type="date" name="date" defaultValue={todayIso()} max={todayIso()} required className={inputClass} />
              </Field>
              <Field label="Type" name="kind">
                <select name="kind" className={inputClass}>
                  <option value="POSITIVE">Positive</option>
                  <option value="DISCIPLINE">Discipline</option>
                </select>
              </Field>
            </div>
            <div className="mt-3">
              <Field label="Note" name="note">
                <textarea name="note" rows={3} required minLength={5} maxLength={500} className={inputClass} />
              </Field>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
