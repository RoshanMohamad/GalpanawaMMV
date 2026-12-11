import { Suspense } from "react";
import { Topbar } from "@/components/shell/Topbar";

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <>
      <Topbar title="Staff" subtitle="Teaching and non-teaching staff registry" />
      <div className="flex flex-col gap-5 p-8">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </div>
    </>
  );
}
