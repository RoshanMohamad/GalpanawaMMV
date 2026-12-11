import type { Metadata } from "next";
import { Card, Pill, StatCard } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "System health" };

type Status = { at: string; ok: boolean; note?: string; bytes?: number; locations?: string[] };

function asStatus(v: unknown): Status | null {
  if (!v || typeof v !== "object" || !("at" in v) || Number.isNaN(Date.parse(String((v as { at: unknown }).at)))) return null;
  return v as Status;
}

function ageText(hours: number) {
  return hours < 48 ? `${Math.round(hours)} h ago` : `${Math.round(hours / 24)} days ago`;
}

/** Figma 30. R-33 / R-39: the backup and restore scripts write `backup.last` and `restore.lastTest` into AppSetting. */
export default async function SystemPage() {
  await requireCapability("admin.backups");
  const [size] = await db.$queryRaw<{ bytes: bigint }[]>`SELECT pg_database_size(current_database()) AS bytes`;
  const [students, enrolments, marks, attendance, audit, backupRow, restoreRow] = await Promise.all([
    db.student.count(),
    db.enrolment.count(),
    db.examMark.count(),
    db.studentAttendance.count(),
    db.auditLog.count(),
    db.appSetting.findUnique({ where: { key: "backup.last" } }),
    db.appSetting.findUnique({ where: { key: "restore.lastTest" } }),
  ]);
  const mb = Number(size.bytes) / 1024 / 1024;
  const backup = asStatus(backupRow?.value);
  const restore = asStatus(restoreRow?.value);
  const now = new Date().getTime();
  const backupHours = backup ? (now - Date.parse(backup.at)) / 3600_000 : null;
  const restoreHours = restore ? (now - Date.parse(restore.at)) / 3600_000 : null;
  const backupGood = !!backup?.ok && backupHours! <= 26;
  const restoreGood = !!restore?.ok && restoreHours! <= 35 * 24;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard title="Database size" value={`${mb.toFixed(1)} MB`} note="Target: stay under 1 GB so the free fallback always fits" tone={mb < 800 ? "green" : "red"} />
        <StatCard
          title="Last backup"
          value={backup ? `${formatDate(new Date(backup.at))} · ${ageText(backupHours!)}` : "None recorded"}
          note={backup ? `${backup.ok ? "Succeeded" : "FAILED"}${backup.locations?.length ? ` · ${backup.locations.join(", ")}` : ""}${backup.note ? ` · ${backup.note}` : ""}` : "Run scripts/backup.sh (see docs/backup.md)"}
          tone={backupGood ? "green" : "red"}
        />
        <StatCard
          title="Last restore test"
          value={restore ? `${formatDate(new Date(restore.at))} · ${ageText(restoreHours!)}` : "None recorded"}
          note={restore ? `${restore.ok ? "Passed" : "FAILED"}${restore.note ? ` · ${restore.note}` : ""}` : "Run scripts/restore-test.sh monthly"}
          tone={restoreGood ? "green" : "red"}
        />
      </div>
      <Card title="Row counts" subtitle="The same counts the monthly restore test compares">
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
      <Card title="Hosting" actions={<Pill tone={backupGood && restoreGood ? "green" : "amber"}>{backupGood && restoreGood ? "Healthy" : "Needs attention"}</Pill>}>
        <p className="text-sm text-muted">
          Production runs on a free VM behind Cloudflare Tunnel, with encrypted backups to Cloudflare R2 and the school’s Google Drive. A backup older than 26 hours or a restore test older than 35 days shows red. Steps are in docs/backup.md and docs/deploy.md.
        </p>
      </Card>
    </div>
  );
}
