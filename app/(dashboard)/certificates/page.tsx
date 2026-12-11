import type { Metadata } from "next";
import { ComingSoon } from "@/components/shell/ComingSoon";
import { requireCapability } from "@/lib/auth/current-user";

export const metadata: Metadata = { title: "Certificates" };

export default async function Page() {
  await requireCapability("certificates.draft");
  return (
    <ComingSoon
      title="Certificates"
      phase={7}
      requirements="R-31"
      frames="24, 34"
      summary="Serial-numbered leaving and character certificates with Principal sign-off."
    />
  );
}
