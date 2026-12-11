"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { parseMarkInput } from "@/lib/domain/termSheet";
import { loadClassTerm } from "@/lib/exams/sheet";

const saveSchema = z.object({
  classId: z.string().min(1),
  term: z.number().int().min(1).max(3),
  enrolmentId: z.string().min(1),
  subjectId: z.string().min(1),
  value: z.string().max(10),
});

export type SaveMarkResult =
  | {
      ok: true;
      /** Fresh server-side numbers for the whole class, so every rank on screen stays right. */
      rows: Record<string, { total: number; average: number | null; rank: number | null; hasAbsent: boolean; complete: boolean; grades: Record<string, string | null> }>;
      subjects: Record<string, { average: number | null }>;
      incomplete: number;
    }
  | { ok: false; error: string };

/**
 * Save one cell (R-16 autosave). Blank clears the cell; "AB" stores absent separately from 0.
 * Edits to an existing mark are written to the audit log (R-36); first entries are tracked by updatedById.
 */
export async function saveMark(input: z.input<typeof saveSchema>): Promise<SaveMarkResult> {
  try {
    const user = await authorize("marks.enter");
    const v = saveSchema.parse(input);
    const parsed = parseMarkInput(v.value);
    if (parsed.kind === "invalid") return { ok: false, error: parsed.reason };

    const data = await loadClassTerm({ user, classId: v.classId, termNumber: v.term });
    if (!data) throw new UserFacingError("You cannot enter marks for this class.");
    if (data.term.locked) throw new UserFacingError("This term's marks are locked. Ask the Principal to unlock them.");
    const person = data.students.find((s) => s.enrolmentId === v.enrolmentId);
    if (!person) throw new UserFacingError("That student is not in this class.");
    if (!person.subjectIds.includes(v.subjectId)) throw new UserFacingError("This student does not sit that subject.");

    await db.$transaction(async (tx) => {
      const term = await tx.term.upsert({
        where: { academicYearId_number: { academicYearId: data.cls.yearId, number: v.term } },
        create: { academicYearId: data.cls.yearId, number: v.term },
        update: {},
      });
      if (term.marksLockedAt) throw new UserFacingError("This term's marks are locked. Ask the Principal to unlock them.");
      const key = { termId_enrolmentId_subjectId: { termId: term.id, enrolmentId: v.enrolmentId, subjectId: v.subjectId } };
      const before = await tx.examMark.findUnique({ where: key });
      const beforeText = before ? (before.isAbsent ? "AB" : String(Number(before.mark))) : "";
      const afterText = parsed.kind === "absent" ? "AB" : parsed.kind === "mark" ? String(parsed.mark) : "";
      if (beforeText === afterText) return;

      if (parsed.kind === "blank") await tx.examMark.delete({ where: key });
      else {
        const row = { mark: parsed.kind === "mark" ? parsed.mark : null, isAbsent: parsed.kind === "absent", updatedById: user.id };
        await tx.examMark.upsert({ where: key, create: { termId: term.id, enrolmentId: v.enrolmentId, subjectId: v.subjectId, ...row }, update: row });
      }
      if (before) {
        const subject = data.subjects.find((s) => s.id === v.subjectId);
        await writeAudit(tx, {
          userId: user.id,
          action: "marks.update",
          entity: "ExamMark",
          entityId: before.id,
          summary: `${data.cls.label} ${data.cls.year} term ${v.term}: ${person.admissionNo} ${subject?.name ?? ""} ${beforeText || "blank"} → ${afterText || "blank"}`,
          before: { mark: beforeText },
          after: { mark: afterText },
        });
      }
    });

    const fresh = await loadClassTerm({ user, classId: v.classId, termNumber: v.term });
    if (!fresh) throw new UserFacingError("Could not reload the sheet.");
    const rows: Extract<SaveMarkResult, { ok: true }>["rows"] = {};
    for (const [id, r] of fresh.sheet.results) rows[id] = { total: r.total, average: r.average, rank: r.rank, hasAbsent: r.hasAbsent, complete: r.complete, grades: r.grades };
    return { ok: true, rows, subjects: Object.fromEntries(Object.entries(fresh.sheet.subjects).map(([id, s]) => [id, { average: s.average }])), incomplete: fresh.sheet.incomplete };
  } catch (err) {
    const e = actionError(err);
    return { ok: false, error: e.error ?? "Could not save." };
  }
}

// ───────────── Lock / unlock a term's marks (Principal only) ─────────────

const lockSchema = z.object({ year: z.coerce.number().int().min(2010).max(2040), term: z.coerce.number().int().min(1).max(3), reason: z.string().trim().max(200).optional() });

async function setLock(fd: FormData, lock: boolean): Promise<ActionState> {
  try {
    const user = await authorize("marks.lock");
    const v = lockSchema.parse(Object.fromEntries(fd.entries()));
    if (!lock && (v.reason?.length ?? 0) < 3) throw new UserFacingError("Give a reason for unlocking.");
    await db.$transaction(async (tx) => {
      const year = await tx.academicYear.findUnique({ where: { year: v.year } });
      if (!year) throw new UserFacingError(`No academic year ${v.year}.`);
      const term = await tx.term.upsert({ where: { academicYearId_number: { academicYearId: year.id, number: v.term } }, create: { academicYearId: year.id, number: v.term }, update: {} });
      if (lock === !!term.marksLockedAt) throw new UserFacingError(lock ? "Already locked." : "Not locked.");
      await tx.term.update({ where: { id: term.id }, data: { marksLockedAt: lock ? new Date() : null, marksLockedById: lock ? user.id : null } });
      await writeAudit(tx, {
        userId: user.id,
        action: lock ? "marks.lock" : "marks.unlock",
        entity: "Term",
        entityId: term.id,
        summary: `${v.year} term ${v.term} marks ${lock ? "locked" : `unlocked: ${v.reason}`}`,
      });
    });
    revalidatePath("/exams", "layout");
    return { ok: true, message: lock ? `Term ${v.term} ${v.year} locked.` : `Term ${v.term} ${v.year} unlocked.` };
  } catch (err) {
    return actionError(err);
  }
}

export async function lockTerm(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return setLock(fd, true);
}
export async function unlockTerm(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return setLock(fd, false);
}
