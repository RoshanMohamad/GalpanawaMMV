import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/ComingSoon";
import { requireCapability } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Reports" };

export default async function Page() {
  await requireCapability("records.view");
  return (
    <ComingSoon
      title="Reports"
      phase={8}
      requirements="R-34"
      frames="25, 32 – 34"
      summary="One-click PDF and Excel for every report."
    />
  );
}
