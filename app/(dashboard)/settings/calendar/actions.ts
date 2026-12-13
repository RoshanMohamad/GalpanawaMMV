"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { parseIso } from "@/lib/domain/calendar";
import { formatDate } from "@/lib/domain/dates";

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date").refine((s) => parseIso(s) !== null, "Not a real date");
const form = (fd: FormData) => Object.fromEntries(fd.entries());

const termSchema = z
  .object({ year: z.coerce.number().int().min(2010).max(2040), term: z.coerce.number().int().min(1).max(3), startDate: iso, endDate: iso })
  .refine((v) => v.startDate <= v.endDate, { message: "The end date is before the start date", path: ["endDate"] });

export async function saveTermDates(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const v = termSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const year = await tx.academicYear.findUnique({ where: { year: v.year } });
      if (!year) throw new UserFacingError(`No academic year ${v.year}.`);
      const key = { academicYearId_number: { academicYearId: year.id, number: v.term } };
      const before = await tx.term.findUnique({ where: key });
      const data = { startDate: parseIso(v.startDate)!, endDate: parseIso(v.endDate)! };
      await tx.term.upsert({ where: key, create: { academicYearId: year.id, number: v.term, ...data }, update: data });
      await writeAudit(tx, { userId: user.id, action: "settings.term.dates", entity: "Term", summary: `${v.year} term ${v.term}: ${formatDate(data.startDate)} to ${formatDate(data.endDate)}`, before: before && { start: before.startDate, end: before.endDate }, after: v });
    });
    revalidatePath("/settings/calendar");
    return { ok: true, message: `Term ${v.term} ${v.year} saved.` };
  } catch (err) {
    return actionError(err);
  }
}

const dayOverrideSchema = z.object({ date: iso, note: z.string().trim().min(2, "Give a short reason (e.g. Poya)").max(80), isSchoolDay: z.enum(["false", "true"]) });

/** A holiday (closed) or an extra working day (open) that differs from the Monday–Friday default. */
export async function saveSchoolDay(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const v = dayOverrideSchema.parse(form(fd));
    const isSchoolDay = v.isSchoolDay === "true";
    await db.$transaction(async (tx) => {
      const date = parseIso(v.date)!;
      await tx.schoolDay.upsert({ where: { date }, create: { date, isSchoolDay, note: v.note, updatedById: user.id }, update: { isSchoolDay, note: v.note, updatedById: user.id } });
      await writeAudit(tx, { userId: user.id, action: "settings.schoolDay.save", entity: "SchoolDay", entityId: v.date, summary: `${formatDate(date)}: ${isSchoolDay ? "open" : "closed"} — ${v.note}` });
    });
    revalidatePath("/settings/calendar");
    return { ok: true, message: `${formatDate(parseIso(v.date))} saved.` };
  } catch (err) {
    return actionError(err);
  }
}

export async function removeSchoolDay(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const date = parseIso(iso.parse(fd.get("date")))!;
    await db.$transaction(async (tx) => {
      await tx.schoolDay.delete({ where: { date } });
      await writeAudit(tx, { userId: user.id, action: "settings.schoolDay.remove", entity: "SchoolDay", entityId: date.toISOString().slice(0, 10), summary: `Calendar entry removed for ${formatDate(date)}` });
    });
    revalidatePath("/settings/calendar");
    return { ok: true, message: "Removed." };
  } catch (err) {
    return actionError(err);
  }
}
