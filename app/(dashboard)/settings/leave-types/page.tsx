import type { Metadata } from "next";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { addLeaveType, toggleLeaveType } from "../actions";
import { NamedList } from "../NamedList";

export const metadata: Metadata = { title: "Leave types" };

export default async function LeaveTypesPage() {
  await requireCapability("admin.settings");
  const items = await db.leaveType.findMany({ orderBy: { sortOrder: "asc" } });
  return (
    <NamedList
      title="Leave types"
      subtitle="Shown when recording staff leave. Disable a type instead of deleting it so old leave records keep their type."
      items={items}
      addAction={addLeaveType}
      toggleAction={toggleLeaveType}
      placeholder="e.g. Study leave"
    />
  );
}
