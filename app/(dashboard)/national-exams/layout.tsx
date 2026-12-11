import { Suspense } from "react";
import { Topbar } from "@/components/shell/Topbar";
import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { NationalNav } from "./NationalNav";

export default function NationalLayout({ children }: LayoutProps<"/national-exams">) {
  return (
    <>
      <Topbar title="National Exams" subtitle="Grade 5 Scholarship, O/L and A/L results, school analysis and trends from 2010" />
      <div className="flex flex-col gap-5 p-4 sm:p-8">
        <Suspense fallback={<div className="h-10" />}>
          <Tabs />
        </Suspense>
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </div>
    </>
  );
}

async function Tabs() {
  const user = await getCurrentUser();
  const tabs = [
    { href: "/national-exams", label: "Grade 5 Scholarship" },
    { href: "/national-exams/ol", label: "G.C.E. O/L" },
    { href: "/national-exams/al", label: "G.C.E. A/L" },
    { href: "/national-exams/trends", label: "Year-by-year trends" },
    ...(user && can(user.role, "nationalExams.edit") ? [{ href: "/national-exams/import", label: "Enter / import results" }] : []),
  ];
  return <NationalNav tabs={tabs} />;
}
