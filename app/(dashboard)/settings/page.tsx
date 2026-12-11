import { redirect } from "next/navigation";
import { requireCapability } from "@/lib/auth/current-user";

export default async function SettingsIndex() {
  await requireCapability("admin.settings");
  redirect("/settings/grade-bands");
}
