"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { parseIso, weekday } from "@/lib/domain/calendar";
import { DAY_NAMES, findClash, periodsFor, timetableDay } from "@/lib/domain/timetable";
import { loadRules } from "@/lib/timetable/queries";

// ───────────── Teaching assignments (R-06) ─────────────

const assignSchema = z.object({
  staffId: z.string().min(1, "Choose the teacher"),
  classId: z.string().min(1, "Choose the class"),
  subjectId: z.string().min(1, "Choose the subject"),
  periodsPerWeek: z.coerce.number().int().min(1, "At least 1 period").max(40),
});

export async function saveAssignment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("timetable.edit");
    const v = assignSchema.parse(Object.fromEntries(fd.entries()));
    await db.$transaction(async (tx) => {
      const cls = await tx.class.findFirst({ where: { id: v.classId, deletedAt: null }, include: { grade: true, academicYear: true } });
      if (!cls) throw new UserFacingError("Class not found.");
      const staff = await tx.staff.findFirst({ where: { id: v.staffId, deletedAt: null, exitDate: null, type: "TEACHING" } });
      if (!staff) throw new UserFacingError("Choose a serving teaching staff member.");
      const subject = await tx.subject.findFirst({ where: { id: v.subjectId, deletedAt: null } });
      if (!subject) throw new UserFacingError("Subject not found.");
      if (cls.grade.level < subject.gradeFrom || cls.grade.level > subject.gradeTo) throw new UserFacingError(`${subject.name} is taught in grades ${subject.gradeFrom} to ${subject.gradeTo}, not grade ${cls.grade.level}.`);
      const { total } = periodsFor(await loadRules(), cls.academicYear.year, cls.grade.level);
      if (v.periodsPerWeek > total) throw new UserFacingError(`A class has only ${total} periods a week.`);

      // Periods for this class in total must still fit in the week.
      const others = await tx.teachingAssignment.aggregate({ _sum: { periodsPerWeek: true }, where: { classId: v.classId, NOT: { subjectId: v.subjectId, staffId: v.staffId } } });
      if ((others._sum.periodsPerWeek ?? 0) + v.periodsPerWeek > total) throw new UserFacingError(`Class ${cls.grade.level}-${cls.name} would have more than ${total} periods a week.`);

      const key = { academicYearId_classId_subjectId_staffId: { academicYearId: cls.academicYearId, classId: v.classId, subjectId: v.subjectId, staffId: v.staffId } };
      const before = await tx.teachingAssignment.findUnique({ where: key });
      const a = await tx.teachingAssignment.upsert({ where: key, create: { academicYearId: cls.academicYearId, classId: v.classId, subjectId: v.subjectId, staffId: v.staffId, periodsPerWeek: v.periodsPerWeek }, update: { periodsPerWeek: v.periodsPerWeek } });
      await writeAudit(tx, { userId: user.id, action: before ? "timetable.assignment.update" : "timetable.assignment.create", entity: "TeachingAssignment", entityId: a.id, summary: `${staff.staffNo} teaches ${subject.code} to ${cls.grade.level}-${cls.name} (${cls.academicYear.year}): ${v.periodsPerWeek} periods/week`, before: before ? { periods: before.periodsPerWeek } : undefined, after: { periods: v.periodsPerWeek } });
    });
    revalidatePath("/timetable", "layout");
    return { ok: true, message: "Assignment saved." };
  } catch (err) {
    return actionError(err);
  }
}

export async function removeAssignment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("timetable.edit");
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const a = await tx.teachingAssignment.findUnique({ where: { id }, include: { staff: true, subject: true, class: { include: { grade: true } } } });
      if (!a) throw new UserFacingError("Assignment not found.");
      const placed = await tx.timetableSlot.count({ where: { academicYearId: a.academicYearId, classId: a.classId, subjectId: a.subjectId, staffId: a.staffId } });
      if (placed > 0) throw new UserFacingError(`${placed} period${placed === 1 ? " is" : "s are"} already placed in the timetable. Clear them in the class timetable first.`);
      await tx.teachingAssignment.delete({ where: { id } });
      await writeAudit(tx, { userId: user.id, action: "timetable.assignment.delete", entity: "TeachingAssignment", entityId: id, summary: `Removed ${a.staff.staffNo} from ${a.subject.code} in ${a.class.grade.level}-${a.class.name}` });
    });
    revalidatePath("/timetable", "layout");
    return { ok: true, message: "Assignment removed." };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Slot editor with clash detection (R-10) ─────────────

const slotSchema = z.object({
  classId: z.string().min(1),
  day: z.number().int().min(1).max(5),
  period: z.number().int().min(1).max(12),
  assignmentId: z.string().nullable(),
  room: z.string().trim().max(30).optional(),
});

export type SlotResult = { ok: true } | { ok: false; error: string };

/** Put a lesson in one cell of a class timetable (or clear it). Teacher and room clashes are refused. */
export async function setSlot(input: z.input<typeof slotSchema>): Promise<SlotResult> {
  try {
    const user = await authorize("timetable.edit");
    const v = slotSchema.parse(input);
    await db.$transaction(async (tx) => {
      const cls = await tx.class.findFirst({ where: { id: v.classId, deletedAt: null }, include: { grade: true, academicYear: true } });
      if (!cls) throw new UserFacingError("Class not found.");
      const { days, periods } = periodsFor(await loadRules(), cls.academicYear.year, cls.grade.level);
      if (v.day > days || v.period > periods) throw new UserFacingError(`Class ${cls.grade.level}-${cls.name} has ${days} days and ${periods} periods a day.`);
      const where = { academicYearId: cls.academicYearId, classId: v.classId, day: v.day, period: v.period };
      const label = `${DAY_NAMES[v.day]} period ${v.period}`;
      const before = await tx.timetableSlot.findFirst({ where, include: { subject: true, staff: true } });

      if (!v.assignmentId) {
        if (before) {
          await tx.timetableSlot.delete({ where: { id: before.id } });
          await writeAudit(tx, { userId: user.id, action: "timetable.slot.clear", entity: "TimetableSlot", entityId: before.id, summary: `${cls.grade.level}-${cls.name} ${label} cleared (${before.subject.code}, ${before.staff.staffNo})` });
        }
        return;
      }
      const a = await tx.teachingAssignment.findFirst({ where: { id: v.assignmentId, classId: v.classId }, include: { subject: true, staff: true } });
      if (!a) throw new UserFacingError("That teacher and subject are not assigned to this class. Add the assignment first.");

      const all = await tx.timetableSlot.findMany({ where: { academicYearId: cls.academicYearId, day: v.day, period: v.period }, include: { class: { include: { grade: true } }, staff: true } });
      const cand = { classId: v.classId, day: v.day, period: v.period, subjectId: a.subjectId, staffId: a.staffId, room: v.room || null };
      const clash = findClash(all, cand);
      if (clash) {
        const other = all.find((s) => s.classId === clash.with.classId)!;
        const who = `${other.class.grade.level}-${other.class.name}`;
        throw new UserFacingError(clash.kind === "teacher" ? `${a.staff.fullName} is already teaching ${who} at ${label}.` : `Room ${v.room} is already used by ${who} at ${label}.`);
      }
      // Weekly quota: do not place more periods than were assigned.
      const placed = await tx.timetableSlot.count({ where: { academicYearId: cls.academicYearId, classId: v.classId, subjectId: a.subjectId, staffId: a.staffId, NOT: { id: before?.id ?? "__none__" } } });
      if (placed + 1 > a.periodsPerWeek) throw new UserFacingError(`${a.subject.name} with ${a.staff.fullName} already has all ${a.periodsPerWeek} periods placed. Raise the periods in Assignments first.`);

      const data = { subjectId: a.subjectId, staffId: a.staffId, room: v.room || null };
      const slot = before ? await tx.timetableSlot.update({ where: { id: before.id }, data }) : await tx.timetableSlot.create({ data: { ...where, ...data } });
      await writeAudit(tx, { userId: user.id, action: before ? "timetable.slot.update" : "timetable.slot.create", entity: "TimetableSlot", entityId: slot.id, summary: `${cls.grade.level}-${cls.name} ${label}: ${a.subject.code} with ${a.staff.staffNo}${v.room ? ` in ${v.room}` : ""}` });
    });
    revalidatePath("/timetable", "layout");
    return { ok: true };
  } catch (err) {
    const e = actionError(err);
    // A concurrent edit can still trip the database's unique rules; say so plainly.
    if (typeof err === "object" && err && "code" in err && (err as { code?: string }).code === "P2002") return { ok: false, error: "Someone else just changed this period. Reload the page and try again." };
    return { ok: false, error: e.error ?? "Could not save." };
  }
}

// ───────────── Daily relief (R-11) ─────────────

const reliefSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period: z.coerce.number().int().min(1).max(12),
  classId: z.string().min(1),
  absentStaffId: z.string().min(1),
  reliefStaffId: z.string().min(1, "Choose a teacher"),
});

export async function assignRelief(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("timetable.edit");
    const v = reliefSchema.parse(Object.fromEntries(fd.entries()));
    const when = parseIso(v.date);
    if (!when) throw new UserFacingError("Invalid date.");
    const day = timetableDay(weekday(v.date));
    if (!day) throw new UserFacingError("Relief is only for school days (Monday to Friday).");
    if (v.reliefStaffId === v.absentStaffId) throw new UserFacingError("The relief teacher cannot be the absent teacher.");
    await db.$transaction(async (tx) => {
      const cls = await tx.class.findFirst({ where: { id: v.classId, deletedAt: null }, include: { academicYear: true, grade: true } });
      if (!cls) throw new UserFacingError("Class not found.");
      const lesson = await tx.timetableSlot.findFirst({ where: { academicYearId: cls.academicYearId, classId: v.classId, day, period: v.period, staffId: v.absentStaffId } });
      if (!lesson) throw new UserFacingError("The absent teacher has no lesson with that class in that period.");
      const teaching = await tx.timetableSlot.findFirst({ where: { academicYearId: cls.academicYearId, staffId: v.reliefStaffId, day, period: v.period } });
      if (teaching) throw new UserFacingError("That teacher has a lesson in this period.");
      const busy = await tx.reliefDuty.findFirst({ where: { date: when, period: v.period, reliefStaffId: v.reliefStaffId } });
      if (busy) throw new UserFacingError("That teacher is already covering another class in this period.");
      const away = await tx.leave.findFirst({ where: { staffId: v.reliefStaffId, approvedAt: { not: null }, rejectedAt: null, fromDate: { lte: when }, toDate: { gte: when } } });
      if (away) throw new UserFacingError("That teacher is on approved leave that day.");
      const existing = await tx.reliefDuty.findUnique({ where: { date_period_classId: { date: when, period: v.period, classId: v.classId } } });
      const r = await tx.reliefDuty.upsert({ where: { date_period_classId: { date: when, period: v.period, classId: v.classId } }, create: { date: when, period: v.period, classId: v.classId, absentStaffId: v.absentStaffId, reliefStaffId: v.reliefStaffId, createdById: user.id }, update: { reliefStaffId: v.reliefStaffId, createdById: user.id } });
      await writeAudit(tx, { userId: user.id, action: existing ? "timetable.relief.update" : "timetable.relief.create", entity: "ReliefDuty", entityId: r.id, summary: `Relief ${v.date} period ${v.period} for ${cls.grade.level}-${cls.name}` });
    });
    revalidatePath("/timetable", "layout");
    return { ok: true, message: "Relief assigned." };
  } catch (err) {
    return actionError(err);
  }
}

export async function removeRelief(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("timetable.edit");
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const r = await tx.reliefDuty.findUnique({ where: { id } });
      if (!r) throw new UserFacingError("Relief entry not found.");
      await tx.reliefDuty.delete({ where: { id } });
      await writeAudit(tx, { userId: user.id, action: "timetable.relief.delete", entity: "ReliefDuty", entityId: id, summary: `Relief removed (period ${r.period})` });
    });
    revalidatePath("/timetable", "layout");
    return { ok: true, message: "Relief removed." };
  } catch (err) {
    return actionError(err);
  }
}
