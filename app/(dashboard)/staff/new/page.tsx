import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { createStaff } from "../actions";
import { StaffFields } from "../StaffFields";

export const metadata: Metadata = { title: "Add staff" };

export default async function NewStaffPage() {
  await requireCapability("registry.edit");
  return (
    <Card title="Add a staff member" subtitle="Qualifications and promotions are added on the next screen.">
      <ActionForm action={createStaff} submitLabel="Save staff member">
        <StaffFields />
      </ActionForm>
    </Card>
  );
}
