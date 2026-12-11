import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import { activityLine } from "@/lib/domain/activities";
import { buildCertificateData, formatSerial, type CertKind, type CertificateData } from "@/lib/domain/certificates";
import { todayIso } from "@/lib/domain/calendar";

type Tx = Prisma.TransactionClient;

/** Next serial for a kind and year. Counters live in AppSetting and only go up, so a number is never reused even if a draft is deleted. */
export async function nextSerial(tx: Tx, kind: CertKind, year: number): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('certificate-serial'))`;
  const key = `certificates.counter.${kind}.${year}`;
  const row = await tx.appSetting.findUnique({ where: { key } });
  const n = (typeof row?.value === "number" ? row.value : 0) + 1;
  await tx.appSetting.upsert({ where: { key }, create: { key, value: n }, update: { value: n } });
  return formatSerial(kind, year, n);
}

/** Collects the printed particulars from the registry at the moment of drafting. */
export async function snapshot(tx: Tx, studentId: string, kind: CertKind, extras: { conduct: string; remarks?: string | null; purpose?: string | null }): Promise<CertificateData> {
  const s = await tx.student.findUniqueOrThrow({
    where: { id: studentId },
    include: { enrolments: { orderBy: { academicYear: { year: "desc" } }, take: 1, include: { class: { include: { grade: true } } } }, activities: { where: { deletedAt: null }, orderBy: { year: "asc" } } },
  });
  const e = s.enrolments[0];
  return buildCertificateData(
    kind,
    s,
    { ...extras, lastClass: e ? `${e.class.grade.level}-${e.class.name}` : null, activities: kind === "CHARACTER" ? s.activities.map(activityLine) : [] },
    new Date(`${todayIso()}T00:00:00Z`),
  );
}
