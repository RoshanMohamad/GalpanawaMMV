import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { ImportForm } from "./ImportForm";

export const metadata: Metadata = { title: "Excel import" };

export default async function ImportPage() {
  await requireCapability("admin.import");
  return (
    <Card title="Import students from Excel" subtitle="For moving 2010–present registers into the system. Rows with problems are skipped and listed; good rows are saved.">
      <ol className="mb-5 list-decimal space-y-1 pl-5 text-sm">
        <li>
          Download the{" "}
          <a href="/api/import/students/template" className="font-semibold text-navy underline">
            Excel template
          </a>{" "}
          and fill one row per student (delete the help and example rows).
        </li>
        <li>Upload it with “Check only” ticked and fix any problems the report shows.</li>
        <li>Untick “Check only” and run again to save. Admission numbers already in the system are never overwritten.</li>
      </ol>
      <ImportForm />
    </Card>
  );
}
