import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, StatCard, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { ACTIVITY_KINDS, ACTIVITY_LABEL, ACTIVITY_LEVELS, countByKind } from "@/lib/domain/activities";
import { currentYear } from "@/lib/registry/queries";
import { studentScope } from "@/lib/registry/scope";
import { addActivity, removeActivity } from "./actions";

export const metadata: Metadata = { title: "Activities" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** R-30: sports, clubs, prefects and awards, by year. */
export default async function ActivitiesPage({ searchParams }: PageProps<"/activities">) {
  const user = await requireCapability("records.view");
  const sp = await searchParams;
  const cur = await currentYear();
  const year = Number(str(sp.year)) || cur?.year || new Date().getFullYear();
  const kind = ACTIVITY_KINDS.find((k) => k === str(sp.kind));
  const [rows, years] = await Promise.all([
    db.activity.findMany({ where: { year, deletedAt: null, ...(kind ? { kind } : {}), student: { deletedAt: null, ...studentScope(user) } }, include: { student: true }, orderBy: [{ kind: "asc" }, { title: "asc" }], take: 500 }),
    db.activity.findMany({ distinct: ["year"], select: { year: true }, orderBy: { year: "desc" } }),
  ]);
  const all = kind ? await db.activity.findMany({ where: { year, deletedAt: null, student: { deletedAt: null, ...studentScope(user) } }, select: { kind: true } }) : rows;
  const counts = countByKind(all);
  const edit = can(user.role, "activities.edit");
  const yearList = [...new Set([year, ...years.map((y) => y.year)])].sort((a, b) => b - a);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {ACTIVITY_KINDS.map((k) => (
          <Link key={k} href={`/activities?year=${year}&kind=${k}`}>
            <StatCard title={ACTIVITY_LABEL[k]} value={counts[k]} tone={kind === k ? "navy" : undefined} />
          </Link>
        ))}
      </div>
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Year
            <select name="year" defaultValue={year} className={inputClass}>
              {yearList.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Type
            <select name="kind" defaultValue={kind ?? ""} className={inputClass}>
              <option value="">All</option>
              {ACTIVITY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {ACTIVITY_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
        </form>
      </Card>
      <Card title={`Activities ${year}`}>
        <Table head={["Type", "Activity or award", "Level", "Position", "Student", ""]}>
          {rows.map((a) => (
            <tr key={a.id}>
              <td>
                <Pill tone={a.kind === "AWARD" ? "green" : a.kind === "PREFECT" ? "navy" : "muted"}>{ACTIVITY_LABEL[a.kind]}</Pill>
              </td>
              <td className="font-semibold">{a.title}</td>
              <td>{a.level ?? "—"}</td>
              <td>{a.position ?? "—"}</td>
              <td>
                <Link href={`/students/${a.studentId}`} className="text-navy hover:underline">
                  {a.student.fullName}
                </Link>{" "}
                <span className="font-mono text-[11px] text-muted">{a.student.admissionNo}</span>
              </td>
              <td>
                {edit && (
                  <ActionForm action={removeActivity} submitLabel="Remove" variant="danger" confirm="Remove this record?">
                    <input type="hidden" name="id" value={a.id} />
                  </ActionForm>
                )}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="text-muted">
                Nothing recorded for {year}.
              </td>
            </tr>
          )}
        </Table>
      </Card>
      {edit && (
        <Card title="Add a record" subtitle={user.role === "CLASS_TEACHER" ? "For students in your own class" : undefined}>
          <ActionForm action={addActivity} submitLabel="Save" resetOnSuccess>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Admission number" name="admissionNo">
                <input name="admissionNo" required className={inputClass} />
              </Field>
              <Field label="Year" name="year">
                <input type="number" name="year" defaultValue={year} min={2010} max={2040} required className={inputClass} />
              </Field>
              <Field label="Type" name="kind">
                <select name="kind" className={inputClass}>
                  {ACTIVITY_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {ACTIVITY_LABEL[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Activity or award" name="title" hint="e.g. Football, Head Prefect, Science Olympiad">
                <input name="title" required maxLength={120} className={inputClass} />
              </Field>
              <Field label="Level" name="level">
                <select name="level" className={inputClass}>
                  <option value="">—</option>
                  {ACTIVITY_LEVELS.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </Field>
              <Field label="Position or result" name="position" hint="e.g. 1st place, Captain">
                <input name="position" maxLength={60} className={inputClass} />
              </Field>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
