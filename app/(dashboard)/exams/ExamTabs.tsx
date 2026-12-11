import Link from "next/link";
import { cx } from "@/components/ui";

/** Tabs for one class: marks entry, results, and the three-term progress report. */
export function ExamTabs({ classId, active }: { classId: string; active: string }) {
  const tabs = [
    ...[1, 2, 3].flatMap((n) => [
      { id: `${n}-entry`, href: `/exams/${classId}/${n}`, label: `Term ${n} marks` },
      { id: `${n}-results`, href: `/exams/${classId}/${n}?view=results`, label: `Term ${n} results` },
    ]),
    { id: "progress", href: `/exams/${classId}/progress`, label: "Progress" },
  ];
  return (
    <nav aria-label="Class exam views" className="flex flex-wrap gap-1 border-b border-line">
      {tabs.map((t) => (
        <Link key={t.id} href={t.href} aria-current={t.id === active ? "page" : undefined} className={cx("-mb-px border-b-2 px-3 py-2 text-sm", t.id === active ? "border-brand-green font-semibold text-navy" : "border-transparent text-muted hover:text-ink")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
