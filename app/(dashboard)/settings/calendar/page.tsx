import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/domain/dates";
import { currentYear } from "@/lib/registry/queries";
import { removeSchoolDay, saveSchoolDay, saveTermDates } from "./actions";

export const metadata: Metadata = { title: "School calendar" };
const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");

export default async function CalendarPage({ searchParams }: PageProps<"/settings/calendar">) {
  await requireCapability("admin.settings");
  const sp = await searchParams;
  const cur = await currentYear();
  const year = Number(typeof sp.year === "string" ? sp.year : cur?.year) || new Date().getFullYear();
  const [terms, days, years] = await Promise.all([
    db.term.findMany({ where: { academicYear: { year } }, orderBy: { number: "asc" } }),
    db.schoolDay.findMany({ where: { date: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) } }, orderBy: { date: "asc" } }),
    db.academicYear.findMany({ orderBy: { year: "desc" } }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <Card title={`School calendar ${year}`} subtitle="Monday–Friday are school days. Add Poya days and holidays as closed; add a Saturday event as open. Attendance percentages use this calendar.">
        <form method="get" className="flex items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Year
            <select name="year" defaultValue={year} className={inputClass}>
              {years.map((y) => (
                <option key={y.id} value={y.year}>
                  {y.year}
                </option>
              ))}
            </select>
          </label>
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
        </form>
      </Card>

      <Card title="Term dates" subtitle="Used for termly attendance. Three terms a year.">
        <Table head={["Term", "Starts", "Ends"]}>
          {[1, 2, 3].map((n) => {
            const t = terms.find((x) => x.number === n);
            return (
              <tr key={n}>
                <td className="font-semibold">Term {n}</td>
                <td>{t?.startDate ? formatDate(t.startDate) : <Pill tone="amber">Not set</Pill>}</td>
                <td>{t?.endDate ? formatDate(t.endDate) : <Pill tone="amber">Not set</Pill>}</td>
              </tr>
            );
          })}
        </Table>
        <ActionForm action={saveTermDates} submitLabel="Save term dates" className="mt-4">
          <input type="hidden" name="year" value={year} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Term" name="term">
              <select id="term" name="term" className={inputClass}>
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    Term {n}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="First day" name="startDate">
              <input id="startDate" name="startDate" type="date" defaultValue={iso(terms[0]?.startDate)} className={inputClass} required />
            </Field>
            <Field label="Last day" name="endDate">
              <input id="endDate" name="endDate" type="date" className={inputClass} required />
            </Field>
          </div>
        </ActionForm>
      </Card>

      <Card title="Holidays and special days" subtitle={`${days.length} entries in ${year}`}>
        <Table head={["Date", "Day", "Note", ""]}>
          {days.map((d) => (
            <tr key={d.date.toISOString()}>
              <td className="font-mono text-xs">{formatDate(d.date)}</td>
              <td>{d.isSchoolDay ? <Pill tone="green">Open</Pill> : <Pill tone="amber">Closed</Pill>}</td>
              <td>{d.note}</td>
              <td>
                <ActionForm action={removeSchoolDay} submitLabel="Remove" variant="danger" confirm="Remove this calendar entry?">
                  <input type="hidden" name="date" value={iso(d.date)} />
                </ActionForm>
              </td>
            </tr>
          ))}
          {days.length === 0 && (
            <tr>
              <td colSpan={4} className="text-muted">
                No holidays added for {year} yet.
              </td>
            </tr>
          )}
        </Table>
        <ActionForm action={saveSchoolDay} submitLabel="Save day" resetOnSuccess className="mt-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Date" name="date">
              <input id="date" name="date" type="date" min={`${year}-01-01`} max={`${year}-12-31`} className={inputClass} required />
            </Field>
            <Field label="School is" name="isSchoolDay">
              <select id="isSchoolDay" name="isSchoolDay" className={inputClass} defaultValue="false">
                <option value="false">Closed (holiday / Poya)</option>
                <option value="true">Open (extra working day)</option>
              </select>
            </Field>
            <Field label="Reason" name="note">
              <input id="note" name="note" placeholder="Poya, Christmas, Sports meet…" className={inputClass} required />
            </Field>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
