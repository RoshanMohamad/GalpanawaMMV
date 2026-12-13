import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui";
import { ExcelImportForm } from "@/components/forms/ExcelImportForm";
import { requireCapability } from "@/lib/auth/current-user";
import { importStaff } from "./actions";

export const metadata: Metadata = { title: "Import staff" };

export default async function StaffImportPage() {
  await requireCapability("admin.import");
  return (
    <Card
      title="Import staff from Excel"
      subtitle="For moving past and present staff records into the system. Rows with problems are skipped and listed; good rows are saved."
      actions={
        <Link href="/staff" className="text-sm text-navy underline">
          Back to staff
        </Link>
      }
    >
      <ol className="mb-5 list-decimal space-y-1 pl-5 text-sm">
        <li>
          Download the{" "}
          <a href="/api/import/staff/template" className="font-semibold text-navy underline">
            Excel template
          </a>{" "}
          and fill one row per staff member (delete the help and example rows).
        </li>
        <li>Upload it with “Check only” ticked and fix any problems the report shows.</li>
        <li>Untick “Check only” and run again to save. Staff numbers and NICs already in the system are never overwritten.</li>
      </ol>
      <ExcelImportForm action={importStaff} keyLabel="Staff no" />
    </Card>
  );
}
