import { Suspense } from "react";
import { Topbar } from "@/components/shell/Topbar";
import { SettingsNav } from "./SettingsNav";

/** Figma 28–30. Every page under /settings checks the Principal-only capability itself. */
export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <>
      <Topbar title="Settings" subtitle="School rules are settings, not code · Principal only" />
      <div className="grid gap-5 p-8 lg:grid-cols-[240px_1fr]">
        <aside>
          <SettingsNav />
        </aside>
        <div className="min-w-0">
          <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
        </div>
      </div>
    </>
  );
}
