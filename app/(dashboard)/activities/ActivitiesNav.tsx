"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const TABS = [
  { href: "/activities", label: "Sports, clubs and awards" },
  { href: "/activities/conduct", label: "Conduct remarks" },
];

export function ActivitiesNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Activities" className="flex flex-wrap gap-1 border-b border-line">
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={pathname === t.href ? "page" : undefined} className={cx("-mb-px border-b-2 px-4 py-3 text-sm", pathname === t.href ? "border-brand-green font-semibold text-navy" : "border-transparent text-muted hover:text-ink")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
