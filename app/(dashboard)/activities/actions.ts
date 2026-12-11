"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { parseIso, todayIso } from "@/lib/domain/calendar";
import { ACTIVITY_KINDS, ACTIVITY_LEVELS } from "@/lib/domain/activities";
import { studentScope } from "@/lib/registry/scope";

const activitySchema = z.object({
  admissionNo: z.string().trim().min(1, "Enter the admission number"),
  year: z.coerce.number().int().min(2010, "Year must be 2010 or later").max(2040),
  kind: z.enum(ACTIVITY_KINDS),
  title: z.string().trim().min(2, "Enter what the activity or award is").max(120),
  level: z.enum(ACTIVITY_LEVELS).optional().or(z.literal("").transform(() => undefined)),
  position: z.string().trim().max(60).optional(),
});

/** R-30: record a sport, club, prefect post or award. Class Teachers can only do this for students in their own class. */
export async function addActivity(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("activities.edit");
    const v = activitySchema.parse(Object.fromEntries(fd.entries()));
    await db.$transaction(async (tx) => {
      const student = await tx.student.findFirst({ where: { admissionNo: v.admissionNo, deletedAt: null, ...studentScope(user) } });
      if (!student) throw new UserFacingError(`No student with admission no ${v.admissionNo} in your records.`);
      const a = await tx.activity.create({ data: { studentId: student.id, year: v.year, kind: v.kind, title: v.title, level: v.level ?? null, position: v.position || null, createdById: user.id } });
      await writeAudit(tx, { userId: user.id, action: "activity.create", entity: "Activity", entityId: a.id, summary: `${v.kind} "${v.title}" (${v.year}) for ${student.admissionNo}` });
    });
    revalidatePath("/activities", "layout");
    return { ok: true, message: "Saved." };
  } catch (err) {
    return actionError(err);
  }
}

export async function removeActivity(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("activities.edit");
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const a = await tx.activity.findFirst({ where: { id, deletedAt: null, student: studentScope(user) }, include: { student: true } });
      if (!a) throw new UserFacingError("Record not found.");
      if (user.role === "CLASS_TEACHER" && a.createdById !== user.id) throw new UserFacingError("You can only remove records you entered.");
      await tx.activity.update({ where: { id }, data: { deletedAt: new Date() } });
      await writeAudit(tx, { userId: user.id, action: "activity.delete", entity: "Activity", entityId: id, summary: `Removed "${a.title}" (${a.year}) for ${a.student.admissionNo}` });
    });
    revalidatePath("/activities", "layout");
    return { ok: true, message: "Removed." };
  } catch (err) {
    return actionError(err);
  }
}

const conductSchema = z.object({
  admissionNo: z.string().trim().min(1, "Enter the admission number"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date"),
  kind: z.enum(["POSITIVE", "DISCIPLINE"]),
  note: z.string().trim().min(5, "Write a short note (at least 5 characters)").max(500),
});

/** Conduct remarks. Sensitive: only people who can see the student can add or read them. */
export async function addConduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("activities.edit");
    const v = conductSchema.parse(Object.fromEntries(fd.entries()));
    if (!parseIso(v.date)) throw new UserFacingError("That is not a valid date.");
    if (v.date > todayIso()) throw new UserFacingError("The date cannot be in the future.");
    await db.$transaction(async (tx) => {
      const student = await tx.student.findFirst({ where: { admissionNo: v.admissionNo, deletedAt: null, ...studentScope(user) } });
      if (!student) throw new UserFacingError(`No student with admission no ${v.admissionNo} in your records.`);
      const n = await tx.conductNote.create({ data: { studentId: student.id, date: parseIso(v.date)!, kind: v.kind, note: v.note, recordedById: user.id } });
      await writeAudit(tx, { userId: user.id, action: "conduct.create", entity: "ConductNote", entityId: n.id, summary: `${v.kind === "POSITIVE" ? "Positive" : "Discipline"} note for ${student.admissionNo}` });
    });
    revalidatePath("/activities", "layout");
    return { ok: true, message: "Note saved." };
  } catch (err) {
    return actionError(err);
  }
}

export async function removeConduct(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("activities.edit");
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const n = await tx.conductNote.findFirst({ where: { id, deletedAt: null, student: studentScope(user) }, include: { student: true } });
      if (!n) throw new UserFacingError("Note not found.");
      if (user.role === "CLASS_TEACHER" && n.recordedById !== user.id) throw new UserFacingError("You can only remove notes you wrote.");
      await tx.conductNote.update({ where: { id }, data: { deletedAt: new Date() } });
      await writeAudit(tx, { userId: user.id, action: "conduct.delete", entity: "ConductNote", entityId: id, summary: `Conduct note removed for ${n.student.admissionNo}` });
    });
    revalidatePath("/activities", "layout");
    return { ok: true, message: "Removed." };
  } catch (err) {
    return actionError(err);
  }
}
