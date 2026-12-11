"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const TABS = [
  { href: "/timetable", label: "Master timetable" },
  { href: "/timetable/classes", label: "Classes" },
  { href: "/timetable/teachers", label: "Teachers" },
  { href: "/timetable/assignments", label: "Assignments" },
  { href: "/timetable/relief", label: "Daily relief" },
];

export function TimetableNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Timetable" className="flex flex-wrap gap-1 border-b border-line">
      {TABS.map((t) => {
        const active = pathname === t.href;
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={cx("-mb-px border-b-2 px-4 py-3 text-sm", active ? "border-brand-green font-semibold text-navy" : "border-transparent text-muted hover:text-ink")}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
