import { Suspense } from "react";
import { Topbar } from "@/components/shell/Topbar";
import { TimetableNav } from "./TimetableNav";

export default function TimetableLayout({ children }: LayoutProps<"/timetable">) {
  return (
    <>
      <Topbar title="Timetable" subtitle="Teaching assignments, class and teacher timetables, relief" />
      <div className="flex flex-col gap-5 p-4 sm:p-8">
        <TimetableNav />
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </div>
    </>
  );
}
