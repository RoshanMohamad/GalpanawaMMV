import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, cx, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import type { ExamKind } from "@/lib/domain/nationalExams";
import { saveResult } from "../actions";
import { NationalImportForm } from "./ImportForm";

export const metadata: Metadata = { title: "Enter national exam results" };
const KINDS: { kind: ExamKind; label: string }[] = [
  { kind: "scholarship", label: "Grade 5 Scholarship" },
  { kind: "ol", label: "G.C.E. O/L" },
  { kind: "al", label: "G.C.E. A/L" },
];

export default async function ImportPage({ searchParams }: PageProps<"/national-exams/import">) {
  await requireCapability("nationalExams.edit");
  const sp = await searchParams;
  const kind = (KINDS.find((k) => k.kind === sp.kind)?.kind ?? "scholarship") as ExamKind;
  const streams = kind === "al" ? await db.aLStream.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }) : [];
  const year = new Date().getFullYear();

  return (
    <div className="flex flex-col gap-5">
      <nav className="flex gap-2">
        {KINDS.map((k) => (
          <Link key={k.kind} href={`/national-exams/import?kind=${k.kind}`} className={cx("rounded-full border px-4 py-1.5 text-sm", k.kind === kind ? "border-navy bg-navy text-white" : "border-line hover:bg-page")}>
            {k.label}
          </Link>
        ))}
      </nav>

      <Card title="Import from Excel" subtitle="Best for a whole year. Importing the same year and index number again replaces that result.">
        <p className="mb-3 text-sm">
          <a href={`/api/national-exams/template?kind=${kind}`} className="font-semibold text-navy underline">
            Download the template
          </a>{" "}
          · fill it in · run “Check only” first · then import.
        </p>
        <NationalImportForm kind={kind} />
      </Card>

      <Card title="Enter one result" subtitle="The student must already be in the registry. Saving the same year and index number replaces the result.">
        <ActionForm action={saveResult} submitLabel="Save result" resetOnSuccess>
          <input type="hidden" name="kind" value={kind} />
          <div className="grid gap-3 md:grid-cols-4">
            <Field label="Admission no" name="admissionNo">
              <input name="admissionNo" required className={inputClass} />
            </Field>
            <Field label="Exam year" name="year">
              <input type="number" name="year" min={2010} max={2040} defaultValue={year} required className={inputClass} />
            </Field>
            <Field label="Index number" name="indexNo">
              <input name="indexNo" required className={inputClass} />
            </Field>
            {kind === "scholarship" && (
              <>
                <Field label="Total marks (0–200)" name="totalMarks">
                  <input type="number" name="totalMarks" min={0} max={200} required className={inputClass} />
                </Field>
                <Field label="District" name="district">
                  <input name="district" required className={inputClass} />
                </Field>
                <Field label="Medium" name="medium">
                  <select name="medium" required className={inputClass}>
                    <option>Tamil</option>
                    <option>Sinhala</option>
                    <option>English</option>
                  </select>
                </Field>
              </>
            )}
            {kind === "ol" && (
              <Field label="Attempt" name="attempt">
                <input type="number" name="attempt" min={1} max={5} defaultValue={1} className={inputClass} />
              </Field>
            )}
            {kind === "al" && (
              <>
                <Field label="Stream" name="stream">
                  <select name="stream" required className={inputClass}>
                    {streams.map((s) => (
                      <option key={s.id}>{s.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Z-score" name="zScore" hint="From the official results">
                  <input name="zScore" inputMode="decimal" className={inputClass} />
                </Field>
                <Field label="District rank" name="districtRank">
                  <input type="number" name="districtRank" min={1} className={inputClass} />
                </Field>
                <Field label="Island rank" name="islandRank">
                  <input type="number" name="islandRank" min={1} className={inputClass} />
                </Field>
                <Field label="University eligible" name="universityEligible">
                  <select name="universityEligible" className={inputClass}>
                    <option value="">Not recorded</option>
                    <option>Yes</option>
                    <option>No</option>
                  </select>
                </Field>
                <Field label="Notes" name="notes">
                  <input name="notes" className={inputClass} />
                </Field>
              </>
            )}
          </div>
          {kind !== "scholarship" && (
            <div className="mt-3">
              <Field label="Subject grades" name="subjectsText" hint={`One per line, like “Mathematics A”. Grades: ${kind === "ol" ? "A B C S W" : "A B C S F"}.`}>
                <textarea name="subjectsText" rows={6} required className={inputClass} />
              </Field>
            </div>
          )}
        </ActionForm>
      </Card>
    </div>
  );
}
