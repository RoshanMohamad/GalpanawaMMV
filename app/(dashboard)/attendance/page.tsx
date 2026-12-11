import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/ComingSoon";
import { requireCapability } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Attendance" };

export default async function Page() {
  await requireCapability("attendance.mark");
  return (
    <ComingSoon
      title="Attendance"
      phase={4}
      requirements="R-12 – R-15"
      frames="06, 12, 13"
      summary="Fast class attendance on phones, monthly registers, staff arrival and leave."
    />
  );
}
