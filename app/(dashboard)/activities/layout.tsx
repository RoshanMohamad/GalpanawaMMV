import { Suspense } from "react";
import { Topbar } from "@/components/shell/Topbar";
import { ActivitiesNav } from "./ActivitiesNav";

export default function ActivitiesLayout({ children }: LayoutProps<"/activities">) {
  return (
    <>
      <Topbar title="Activities" subtitle="Sports, clubs, prefects, awards and conduct remarks" />
      <div className="flex flex-col gap-5 p-4 sm:p-8">
        <ActivitiesNav />
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </div>
    </>
  );
}
