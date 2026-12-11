import Link from "next/link";
import type { ReactNode } from "react";

/** Page header from the Figma Topbar component: title, subtitle, global search, notifications. */
export function Topbar({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex h-[72px] items-center gap-4 border-b border-line bg-card px-8">
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-bold">{title}</h1>
        {subtitle && <p className="truncate text-[13px] text-muted">{subtitle}</p>}
      </div>
      {actions}
      <Link
        href="/search"
        className="hidden w-72 items-center gap-2 rounded-lg border border-line bg-page px-3 py-2 text-[13px] text-muted hover:border-navy md:flex"
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.3-4.3" />
        </svg>
        Search by name, index no or NIC…
      </Link>
    </header>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-5 p-8">{children}</div>;
}
