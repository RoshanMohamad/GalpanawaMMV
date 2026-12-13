import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, Topbar } from "@/components/shell/Topbar";
import { Card, inputClass } from "@/components/ui";
import { ExcelImportForm } from "@/components/forms/ExcelImportForm";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { currentYear, listYears } from "@/lib/registry/queries";
import { importMarks } from "./actions";

export const metadata: Metadata = { title: "Import marks" };

export default async function MarksImportPage({ searchParams }: PageProps<"/exams/import">) {
  await requireCapability("admin.import");
  const sp = await searchParams;
  const cur = await currentYear();
  const year = Number(typeof sp.year === "string" ? sp.year : cur?.year) || new Date().getFullYear();
  const [years, classes] = await Promise.all([
    listYears(),
    db.class.findMany({ where: { deletedAt: null, academicYear: { year } }, include: { grade: true }, orderBy: [{ grade: { level: "asc" } }, { name: "asc" }] }),
  ]);

  return (
    <>
      <Topbar title="Term Exams" subtitle="Import past term-exam marks from Excel" />
      <PageBody>
        <Card
          title="1. Get a template"
          subtitle="A class template lists that class's students and subjects, ready to type marks into. The blank template has every subject."
          actions={
            <Link href="/exams" className="text-sm text-navy underline">
              Back to term exams
            </Link>
          }
        >
          <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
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
            <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show classes</button>
          </form>
          <form method="get" action="/api/import/marks/template" className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium">
              Class in {year}
              <select name="classId" className={inputClass} required>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.grade.level}-{c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              Term
              <select name="term" className={inputClass}>
                <option value="1">Term 1</option>
                <option value="2">Term 2</option>
                <option value="3">Term 3</option>
              </select>
            </label>
            <button className="rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={classes.length === 0}>
              Download class template
            </button>
            <a href="/api/import/marks/template" className="text-sm text-navy underline">
              or the blank template
            </a>
          </form>
          {classes.length === 0 && <p className="mt-2 text-sm text-muted">No classes in {year}. Import the students for that year first.</p>}
        </Card>
        <Card title="2. Upload the filled sheet" subtitle="Rows with problems are skipped and listed; good rows are saved. Locked terms are refused.">
          <ol className="mb-5 list-decimal space-y-1 pl-5 text-sm">
            <li>Type marks (0–100), AB for absent, or leave blank. Blank cells never delete a saved mark.</li>
            <li>Upload with “Check only” ticked and fix any problems the report shows.</li>
            <li>Untick “Check only” and run again to save. Changes to marks already saved are written to the audit log.</li>
          </ol>
          <ExcelImportForm action={importMarks} keyLabel="Admission no" />
        </Card>
      </PageBody>
    </>
  );
}
