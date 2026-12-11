import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/ComingSoon";
import { requireCapability } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Search" };

export default async function Page() {
  await requireCapability("records.view");
  return (
    <ComingSoon
      title="Search"
      phase={2}
      requirements="R-25 – R-29"
      frames="05, 22"
      summary="Instant search by name, admission no, index no, NIC, year, class and subject."
    />
  );
}
