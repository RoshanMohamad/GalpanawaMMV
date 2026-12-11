import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/ComingSoon";
import { requireCapability } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Term Exams" };

export default async function Page() {
  await requireCapability("marks.enter");
  return (
    <ComingSoon
      title="Term Exams"
      phase={3}
      requirements="R-16 – R-20"
      frames="03, 32, 33"
      summary="Marks grid, ranks, averages, grade distribution and progress reports."
    />
  );
}
