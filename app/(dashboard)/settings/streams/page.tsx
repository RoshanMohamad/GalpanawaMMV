import type { Metadata } from "next";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { addStream, toggleStream } from "../actions";
import { NamedList } from "../NamedList";

export const metadata: Metadata = { title: "A/L streams" };

export default async function StreamsPage() {
  await requireCapability("admin.settings");
  const items = await db.aLStream.findMany({ orderBy: { sortOrder: "asc" } });
  return (
    <NamedList
      title="A/L streams"
      subtitle="Used for A/L classes and results. Disable a stream instead of deleting it so past results keep their stream."
      items={items}
      addAction={addStream}
      toggleAction={toggleStream}
      placeholder="e.g. Biosystems Technology"
    />
  );
}
