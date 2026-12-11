import { Suspense } from "react";
import { Topbar } from "@/components/shell/Topbar";
import { StudentsNav } from "./StudentsNav";

/** Figma 07–09. Each page checks its own capability; Class Teachers only see the list and detail pages. */
export default function StudentsLayout({ children }: LayoutProps<"/students">) {
  return (
    <>
      <Topbar title="Students" subtitle="Registry, classes, yearly enrolments and promotions" />
      <div className="flex flex-col gap-5 p-8">
        <StudentsNav />
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </div>
    </>
  );
}
