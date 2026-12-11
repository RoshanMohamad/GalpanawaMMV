"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const TABS = [
  { href: "/students", label: "All students" },
  { href: "/students/new", label: "Add student" },
  { href: "/students/classes", label: "Classes" },
  { href: "/students/promotion", label: "Year-end promotion" },
  { href: "/students/import", label: "Excel import" },
];

export function StudentsNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Students" className="flex flex-wrap gap-1 border-b border-line">
      {TABS.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cx("-mb-px border-b-2 px-4 py-2.5 text-sm", active ? "border-brand-green font-semibold text-navy" : "border-transparent text-muted hover:text-ink")}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
