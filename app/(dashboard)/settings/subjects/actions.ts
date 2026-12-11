"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";

const subjectSchema = z
  .object({
    code: z.string().trim().min(2, "Enter a short code").max(12).transform((s) => s.toUpperCase()),
    name: z.string().trim().min(2, "Enter the subject name").max(60),
    gradeFrom: z.coerce.number().int().min(1).max(13),
    gradeTo: z.coerce.number().int().min(1).max(13),
    isOptional: z.literal("on").optional(),
  })
  .refine((v) => v.gradeFrom <= v.gradeTo, { message: "“From grade” must not be after “to grade”", path: ["gradeTo"] });

/** Add a subject, or update the one with the same code. */
export async function saveSubject(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const v = subjectSchema.parse(Object.fromEntries(fd.entries()));
    const data = { name: v.name, gradeFrom: v.gradeFrom, gradeTo: v.gradeTo, isOptional: v.isOptional === "on", deletedAt: null };
    await db.$transaction(async (tx) => {
      const before = await tx.subject.findUnique({ where: { code: v.code } });
      const saved = await tx.subject.upsert({ where: { code: v.code }, create: { code: v.code, ...data }, update: data });
      await writeAudit(tx, { userId: user.id, action: before ? "settings.subject.update" : "settings.subject.create", entity: "Subject", entityId: saved.id, summary: `Subject ${v.code} ${v.name} (grades ${v.gradeFrom}–${v.gradeTo})`, before, after: data });
    });
    revalidatePath("/settings/subjects");
    return { ok: true, message: "Subject saved." };
  } catch (err) {
    return actionError(err);
  }
}

export async function removeSubject(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const s = await tx.subject.findUnique({ where: { id } });
      if (!s) throw new UserFacingError("Subject not found.");
      await tx.subject.update({ where: { id }, data: { deletedAt: new Date() } });
      await writeAudit(tx, { userId: user.id, action: "settings.subject.remove", entity: "Subject", entityId: id, summary: `Subject ${s.code} removed (past marks are kept)` });
    });
    revalidatePath("/settings/subjects");
    return { ok: true, message: "Subject removed." };
  } catch (err) {
    return actionError(err);
  }
}
