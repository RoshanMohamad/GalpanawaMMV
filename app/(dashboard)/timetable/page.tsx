import type { Metadata } from "next";
import { Alert, Card } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { DAY_NAMES, periodsFor } from "@/lib/domain/timetable";
import { classLabel, loadClasses, loadRules, loadSlots, resolveYear } from "@/lib/timetable/queries";
import { YearPicker } from "./YearPicker";

export const metadata: Metadata = { title: "Master timetable" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** R-09: every class, every period, on one page. */
export default async function MasterPage({ searchParams }: PageProps<"/timetable">) {
  await requireCapability("timetable.view");
  const sp = await searchParams;
  const year = await resolveYear(str(sp.year));
  if (!year) return <Alert tone="amber">No academic year has been set up.</Alert>;
  const [years, classes, slots, rules] = await Promise.all([db.academicYear.findMany({ orderBy: { year: "desc" } }), loadClasses(year.id), loadSlots(year.id), loadRules()]);
  const periods = Math.max(8, ...classes.map((c) => periodsFor(rules, year.year, c.grade.level).periods));
  const at = new Map(slots.map((s) => [`${s.classId}|${s.day}-${s.period}`, s]));

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <YearPicker years={years.map((y) => y.year)} year={year.year} />
      </Card>
      <Card
        title={`Master timetable ${year.year}`}
        subtitle={`${slots.length} periods placed across ${classes.length} classes. Cells show the subject code.`}
        actions={
          <span className="flex gap-2">
            <a href={`/api/timetable/master/pdf?year=${year.year}`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
              PDF (A4 landscape)
            </a>
            <a href={`/api/timetable/master/xlsx?year=${year.year}`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
              Excel
            </a>
          </span>
        }
      >
        <div className="overflow-x-auto">
          <table className="border-collapse text-[11px]">
            <thead>
              <tr>
                <th rowSpan={2} className="sticky left-0 bg-sky-soft p-1.5 text-left text-navy">
                  Class
                </th>
                {[1, 2, 3, 4, 5].map((d) => (
                  <th key={d} colSpan={periods} className="border-l-2 border-navy bg-sky-soft p-1.5 text-navy">
                    {DAY_NAMES[d]}
                  </th>
                ))}
              </tr>
              <tr>
                {[1, 2, 3, 4, 5].flatMap((d) => Array.from({ length: periods }, (_, p) => (
                  <th key={`${d}-${p}`} className={`bg-sky-soft px-1 py-0.5 font-normal text-muted ${p === 0 ? "border-l-2 border-navy" : ""}`}>
                    {p + 1}
                  </th>
                )))}
              </tr>
            </thead>
            <tbody>
              {classes.map((c) => (
                <tr key={c.id}>
                  <th className="sticky left-0 border-b border-line bg-card p-1.5 text-left">{classLabel(c)}</th>
                  {[1, 2, 3, 4, 5].flatMap((d) => Array.from({ length: periods }, (_, p) => {
                    const s = at.get(`${c.id}|${d}-${p + 1}`);
                    return (
                      <td key={`${d}-${p}`} title={s ? `${s.subject.name} - ${s.staff.fullName}` : undefined} className={`border-b border-line px-1 py-1 text-center ${p === 0 ? "border-l-2 border-l-navy" : ""}`}>
                        {s?.subject.code ?? <span className="text-slate-300">·</span>}
                      </td>
                    );
                  }))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
