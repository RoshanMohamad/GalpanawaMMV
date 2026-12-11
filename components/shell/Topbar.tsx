import { SearchBox } from "./SearchBox";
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
      <SearchBox />
    </header>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-5 p-8">{children}</div>;
}
