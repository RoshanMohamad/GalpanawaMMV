import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Pill } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { getSetting } from "@/lib/settings";
import { saveRules } from "../actions";

export const metadata: Metadata = { title: "Attendance & exam rules" };

export default async function RulesPage() {
  await requireCapability("admin.settings");
  const [lateCountsAsPresent, flagAbsent] = await Promise.all([
    getSetting("attendance.lateCountsAsPresent"),
    getSetting("exams.flagAbsentOnRankLists"),
  ]);

  return (
    <Card title="Attendance & exam rules" subtitle="These change how percentages and rank lists are calculated" actions={<Pill tone="amber">⚠ Confirm with Principal</Pill>}>
      <ActionForm action={saveRules} submitLabel="Save rules">
        <Toggle name="lateCountsAsPresent" defaultChecked={lateCountsAsPresent} label="A Late mark counts as present" hint="Attendance % = (school days − absent) ÷ school days. Late is still reported separately." />
        <Toggle name="flagAbsentOnRankLists" defaultChecked={flagAbsent} label="Flag students with an absent (AB) subject on rank lists" hint="AB is always stored separately from 0. Average = total ÷ subjects actually sat." />
      </ActionForm>
    </Card>
  );
}

function Toggle({ name, label, hint, defaultChecked }: { name: string; label: string; hint: string; defaultChecked: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-line p-3 hover:bg-page">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 h-5 w-5 accent-brand-green" />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
    </label>
  );
}
