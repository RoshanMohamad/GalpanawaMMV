import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";

type Tx = Prisma.TransactionClient;

export type AuditEntry = {
  userId: string | null;
  action: string; // "settings.gradeScale.update"
  entity: string; // "GradeScale"
  entityId?: string | null;
  summary?: string;
  before?: unknown;
  after?: unknown;
};

/**
 * Append an audit entry (R-36). Call inside the same transaction as the change,
 * so a change is never saved without its audit record. Never log passwords or hashes.
 */
export async function writeAudit(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.auditLog.create({
    data: {
      userId: entry.userId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      summary: entry.summary ?? null,
      before: toJson(entry.before),
      after: toJson(entry.after),
    },
  });
}

function toJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}
