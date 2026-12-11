import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/ComingSoon";
import { requireCapability } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "National Exams" };

export default async function Page() {
  await requireCapability("nationalExams.view");
  return (
    <ComingSoon
      title="National Exams"
      phase={6}
      requirements="R-21 – R-24"
      frames="18 – 21"
      summary="Grade 5 Scholarship, O/L and A/L results with trends from 2010."
    />
  );
}
