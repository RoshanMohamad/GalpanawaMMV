import "server-only";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { ALRow, NationalRow, OLRow, ScholarshipRow } from "@/lib/domain/nationalRows";
import { findDuplicateIndexes } from "@/lib/domain/nationalRows";

type Tx = Prisma.TransactionClient;
export type Problem = { row: number; admissionNo: string; messages: string[] };
export type Resolved = { rowNumber: number; value: NationalRow; studentId: string; streamId?: string };

/**
 * Checks parsed rows against the database: the student must exist, the A/L stream must be known, and an
 * index number already used by a different student is refused. Returns the rows that are safe to save.
 */
export async function resolveRows(rows: { rowNumber: number; value: NationalRow }[]): Promise<{ good: Resolved[]; problems: Problem[] }> {
  const problems: Problem[] = [];
  const dupes = findDuplicateIndexes(rows.map((r) => ({ rowNumber: r.rowNumber, year: r.value.year, indexNo: r.value.indexNo })));
  const students = new Map((await db.student.findMany({ where: { deletedAt: null, admissionNo: { in: rows.map((r) => r.value.admissionNo) } }, select: { id: true, admissionNo: true } })).map((s) => [s.admissionNo, s.id]));
  const streams = new Map((await db.aLStream.findMany()).map((s) => [s.name.toLowerCase(), s.id]));
  const taken = new Map<string, string>();
  for (const kind of ["scholarship", "ol", "al"] as const) {
    const of = rows.filter((r) => r.value.kind === kind);
    if (of.length === 0) continue;
    const where = { OR: of.map((r) => ({ year: r.value.year, indexNo: r.value.indexNo })) };
    const found = kind === "scholarship" ? await db.scholarshipResult.findMany({ where, select: { year: true, indexNo: true, studentId: true } }) : kind === "ol" ? await db.oLResult.findMany({ where, select: { year: true, indexNo: true, studentId: true } }) : await db.aLResult.findMany({ where, select: { year: true, indexNo: true, studentId: true } });
    for (const f of found) taken.set(`${kind}|${f.year}|${f.indexNo}`, f.studentId);
  }
  const good: Resolved[] = [];
  for (const r of rows) {
    const v = r.value;
    const messages: string[] = [];
    const studentId = students.get(v.admissionNo);
    if (!studentId) messages.push(`No student with admission no ${v.admissionNo}`);
    const dup = dupes.get(r.rowNumber);
    if (dup) messages.push(dup);
    let streamId: string | undefined;
    if (v.kind === "al") {
      streamId = streams.get(v.stream.toLowerCase());
      if (!streamId) messages.push(`Unknown stream "${v.stream}". Add it under Settings › Streams first`);
    }
    const owner = taken.get(`${v.kind}|${v.year}|${v.indexNo}`);
    if (owner && studentId && owner !== studentId) messages.push(`Index number ${v.indexNo} (${v.year}) already belongs to a different student`);
    if (messages.length) problems.push({ row: r.rowNumber, admissionNo: v.admissionNo, messages });
    else good.push({ rowNumber: r.rowNumber, value: v, studentId: studentId!, streamId });
  }
  return { good, problems: problems.sort((a, b) => a.row - b.row) };
}

/** Insert or replace results (matched on year + index number). Call inside a transaction. */
export async function saveResolved(tx: Tx, rows: Resolved[]): Promise<{ created: number; updated: number }> {
  let created = 0;
  let updated = 0;
  for (const r of rows) {
    const v = r.value;
    if (v.kind === "scholarship") {
      const key = { year_indexNo: { year: v.year, indexNo: v.indexNo } };
      const had = await tx.scholarshipResult.findUnique({ where: key });
      const data = { studentId: r.studentId, totalMarks: v.totalMarks, district: v.district, medium: v.medium };
      await tx.scholarshipResult.upsert({ where: key, create: { year: v.year, indexNo: v.indexNo, ...data }, update: data });
      if (had) updated++;
      else created++;
    } else if (v.kind === "ol") {
      const key = { year_indexNo: { year: v.year, indexNo: v.indexNo } };
      const had = await tx.oLResult.findUnique({ where: key });
      const res = await tx.oLResult.upsert({ where: key, create: { year: v.year, indexNo: v.indexNo, studentId: r.studentId, attempt: v.attempt }, update: { studentId: r.studentId, attempt: v.attempt } });
      await tx.oLSubjectGrade.deleteMany({ where: { olResultId: res.id } });
      await tx.oLSubjectGrade.createMany({ data: v.grades.map((g) => ({ olResultId: res.id, subject: g.subject, grade: g.grade })) });
      if (had) updated++;
      else created++;
    } else {
      const key = { year_indexNo: { year: v.year, indexNo: v.indexNo } };
      const had = await tx.aLResult.findUnique({ where: key });
      const data = { studentId: r.studentId, streamId: r.streamId!, zScore: v.zScore, districtRank: v.districtRank, islandRank: v.islandRank, universityEligible: v.universityEligible, universityNotes: v.notes };
      const res = await tx.aLResult.upsert({ where: key, create: { year: v.year, indexNo: v.indexNo, ...data }, update: data });
      await tx.aLSubjectGrade.deleteMany({ where: { alResultId: res.id } });
      await tx.aLSubjectGrade.createMany({ data: v.grades.map((g) => ({ alResultId: res.id, subject: g.subject, grade: g.grade })) });
      if (had) updated++;
      else created++;
    }
  }
  return { created, updated };
}

export async function auditNational(tx: Tx, userId: string, action: string, kind: string, summary: string, after?: unknown) {
  await writeAudit(tx, { userId, action: `nationalExams.${action}`, entity: kind === "scholarship" ? "ScholarshipResult" : kind === "ol" ? "OLResult" : "ALResult", summary, after });
}

export type { ScholarshipRow, OLRow, ALRow };
