import Link from "next/link";
import { ActionForm } from "@/components/forms/ActionForm";
import { Pill, inputClass } from "@/components/ui";
import type { ExamKind } from "@/lib/domain/nationalExams";
import { deleteResult } from "./actions";

/** Year picker as a GET form (keeps the page cacheable and bookmarkable). */
export function YearForm({ years, year, extra }: { years: number[]; year: number; extra?: React.ReactNode }) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-xs font-medium">
        Exam year
        <select name="year" defaultValue={year} className={inputClass}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      {extra}
      <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
    </form>
  );
}

export const ExportLink = ({ query }: { query: string }) => (
  <a href={`/api/national-exams/export?${query}`} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page">
    Excel
  </a>
);

export function StudentLink({ id, name }: { id: string; name: string }) {
  return (
    <Link href={`/students/${id}`} className="text-navy hover:underline">
      {name}
    </Link>
  );
}

export function GradePills({ grades }: { grades: { subject: string; grade: string }[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {grades.map((g) => (
        <span key={g.subject} className="rounded bg-page px-1.5 py-0.5 text-[11px]">
          {g.subject} <b className={g.grade === "W" || g.grade === "F" ? "text-danger" : "text-navy"}>{g.grade}</b>
        </span>
      ))}
    </div>
  );
}

export function DeleteButton({ kind, id }: { kind: ExamKind; id: string }) {
  return (
    <ActionForm action={deleteResult} submitLabel="Delete" variant="danger" confirm="Delete this result? This is recorded in the audit log.">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
    </ActionForm>
  );
}

export const pct = (v: number | null) => (v == null ? "—" : `${v}%`);
export const PassPill = ({ v }: { v: number | null }) => (v == null ? <span className="text-muted">—</span> : <Pill tone={v >= 50 ? "green" : "amber"}>{v}%</Pill>);
