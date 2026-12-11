import type { Metadata } from "next";
import { Card, Pill, StatCard } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "System health" };

/** Figma 30. Phase 0 shows live database figures; backup and restore-test status arrives with Phase 8 (R-33, R-39). */
export default async function SystemPage() {
  await requireCapability("admin.backups");
  const [size] = await db.$queryRaw<{ bytes: bigint }[]>`SELECT pg_database_size(current_database()) AS bytes`;
  const [students, enrolments, marks, attendance, audit] = await Promise.all([
    db.student.count(),
    db.enrolment.count(),
    db.examMark.count(),
    db.studentAttendance.count(),
    db.auditLog.count(),
  ]);
  const mb = Number(size.bytes) / 1024 / 1024;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard title="Database size" value={`${mb.toFixed(1)} MB`} note="Target: stay under 1 GB so the free fallback always fits" tone={mb < 800 ? "green" : "red"} />
        <StatCard title="Last backup" value="Not set up" note="Nightly encrypted backups come in Phase 8" tone="red" />
        <StatCard title="Last restore test" value="Not set up" note="Monthly restore check comes in Phase 8" tone="red" />
      </div>
      <Card title="Row counts" subtitle="The same counts the monthly restore test will compare">
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {[
            ["Students", students],
            ["Enrolments", enrolments],
            ["Exam marks", marks],
            ["Attendance exceptions", attendance],
            ["Audit entries", audit],
          ].map(([k, v]) => (
            <li key={k as string} className="flex justify-between rounded-lg bg-page px-3 py-2">
              <span>{k}</span>
              <span className="font-semibold">{(v as number).toLocaleString("en-GB")}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Hosting" actions={<Pill tone="amber">Phase 8</Pill>}>
        <p className="text-sm text-muted">
          Production runs on the free Oracle Cloud VM behind Cloudflare Tunnel, with encrypted backups to Cloudflare R2 and the school’s Google Drive (CLAUDE.md §2a).
        </p>
      </Card>
    </div>
  );
}
