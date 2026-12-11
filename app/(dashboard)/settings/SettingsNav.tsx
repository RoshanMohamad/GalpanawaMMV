"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const ITEMS = [
  { href: "/settings/grade-bands", label: "Grade bands" },
  { href: "/settings/rules", label: "Attendance & exam rules" },
  { href: "/settings/calendar", label: "School calendar" },
  { href: "/settings/periods", label: "Periods & timetable" },
  { href: "/settings/subjects", label: "Subjects" },
  { href: "/settings/leave-types", label: "Leave types" },
  { href: "/settings/streams", label: "A/L streams" },
  { href: "/settings/ol-rule", label: "O/L qualification rule" },
  { href: "/settings/scholarship-cutoffs", label: "Scholarship cut-offs" },
  { href: "/settings/users", label: "Users & roles" },
  { href: "/settings/audit", label: "Audit log" },
  { href: "/settings/system", label: "System health" },
];

export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings" className="flex flex-col gap-0.5 rounded-xl border border-line bg-card p-2">
      {ITEMS.map((i) => {
        const active = pathname === i.href;
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={cx("rounded-lg px-3 py-2 text-sm", active ? "bg-sky-soft font-semibold text-navy" : "hover:bg-page")}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
