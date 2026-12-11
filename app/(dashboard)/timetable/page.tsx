import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/ComingSoon";
import { requireCapability } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Timetable" };

export default async function Page() {
  await requireCapability("timetable.view");
  return (
    <ComingSoon
      title="Timetable"
      phase={5}
      requirements="R-06 – R-11"
      frames="04, 14 – 17"
      summary="Teaching assignments, class/teacher/master timetables, clash detection and relief."
    />
  );
}
