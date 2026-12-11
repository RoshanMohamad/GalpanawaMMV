import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/ComingSoon";
import { requireCapability } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Activities" };

export default async function Page() {
  await requireCapability("records.view");
  return (
    <ComingSoon
      title="Activities"
      phase={7}
      requirements="R-30"
      frames="23"
      summary="Sports, clubs, prefects, awards and conduct notes."
    />
  );
}
