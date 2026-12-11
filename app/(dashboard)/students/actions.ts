"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import {
  classSchema,
  classTeacherSchema,
  copyClassesSchema,
  enrolSchema,
  guardianSchema,
  idSchema,
  leavingSchema,
  promotionSchema,
  studentSchema,
} from "@/lib/validation/registry";
import { planStep, type PromotionDecision } from "@/lib/domain/promotion";

const form = (fd: FormData) => Object.fromEntries(fd.entries());

async function assertAdmissionFree(admissionNo: string, exceptId?: string) {
  const clash = await db.student.findUnique({ where: { admissionNo }, select: { id: true } });
  if (clash && clash.id !== exceptId) throw new UserFacingError(`Admission number ${admissionNo} is already used by another student.`);
}

// ───────────── Student create / update ─────────────

export async function createStudent(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await authorize("registry.edit");
    const v = studentSchema.parse(form(fd));
    const classId = String(fd.get("classId") ?? "");
    const guardianName = String(fd.get("guardianName") ?? "").trim();
    const guardian = guardianName
      ? guardianSchema.parse({
          name: guardianName,
          relationship: fd.get("guardianRelationship") || "Guardian",
          phone: fd.get("guardianPhone") ?? "",
        })
      : null;
    await assertAdmissionFree(v.admissionNo);

    id = await db.$transaction(async (tx) => {
      const cls = classId ? await tx.class.findFirst({ where: { id: classId, deletedAt: null } }) : null;
      if (classId && !cls) throw new UserFacingError("That class no longer exists.");
      const student = await tx.student.create({
        data: {
          ...v,
          nicNormalized: v.nic,
          createdById: user.id,
          updatedById: user.id,
          ...(guardian ? { guardians: { create: guardian } } : {}),
          ...(cls ? { enrolments: { create: { academicYearId: cls.academicYearId, classId: cls.id, createdById: user.id } } } : {}),
        },
      });
      await writeAudit(tx, {
        userId: user.id,
        action: "student.create",
        entity: "Student",
        entityId: student.id,
        summary: `Student ${v.admissionNo} added`,
        after: { admissionNo: v.admissionNo, classId: cls?.id ?? null },
      });
      return student.id;
    });
    revalidatePath("/students");
  } catch (err) {
    return actionError(err);
  }
  redirect(`/students/${id}`);
}

export async function updateStudent(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const { id } = idSchema.parse(form(fd));
    const v = studentSchema.parse(form(fd));
    await assertAdmissionFree(v.admissionNo, id);
    await db.$transaction(async (tx) => {
      const before = await tx.student.findFirst({ where: { id, deletedAt: null } });
      if (!before) throw new UserFacingError("Student not found.");
      await tx.student.update({ where: { id }, data: { ...v, nicNormalized: v.nic, updatedById: user.id } });
      await writeAudit(tx, {
        userId: user.id,
        action: "student.update",
        entity: "Student",
        entityId: id,
        summary: `Student ${v.admissionNo} details edited`,
        before: pick(before, v),
        after: v,
      });
    });
    revalidatePath(`/students/${id}`);
    revalidatePath("/students");
    return { ok: true, message: "Student saved." };
  } catch (err) {
    return actionError(err);
  }
}

function pick(row: Record<string, unknown>, like: Record<string, unknown>) {
  return Object.fromEntries(Object.keys(like).map((k) => [k, row[k]]));
}

// ───────────── Guardians ─────────────

export async function addGuardian(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const { id: studentId } = idSchema.parse({ id: fd.get("studentId") });
    const v = guardianSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const g = await tx.guardian.create({ data: { ...v, studentId } });
      await writeAudit(tx, { userId: user.id, action: "guardian.create", entity: "Guardian", entityId: g.id, summary: `Guardian added to student ${studentId}`, after: { name: v.name, relationship: v.relationship } });
    });
    revalidatePath(`/students/${studentId}`);
    return { ok: true, message: "Guardian added." };
  } catch (err) {
    return actionError(err);
  }
}

export async function removeGuardian(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const { id } = idSchema.parse(form(fd));
    const g = await db.guardian.findFirst({ where: { id, deletedAt: null } });
    if (!g) throw new UserFacingError("Guardian not found.");
    await db.$transaction(async (tx) => {
      await tx.guardian.update({ where: { id }, data: { deletedAt: new Date() } });
      await writeAudit(tx, { userId: user.id, action: "guardian.remove", entity: "Guardian", entityId: id, summary: `Guardian removed from student ${g.studentId}`, before: { name: g.name, relationship: g.relationship } });
    });
    revalidatePath(`/students/${g.studentId}`);
    return { ok: true, message: "Guardian removed." };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Enrolment (class for a year) ─────────────

export async function setEnrolment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const v = enrolSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const cls = await tx.class.findFirst({ where: { id: v.classId, deletedAt: null }, include: { grade: true } });
      if (!cls) throw new UserFacingError("That class no longer exists.");
      const student = await tx.student.findFirst({ where: { id: v.studentId, deletedAt: null } });
      if (!student) throw new UserFacingError("Student not found.");
      const key = { studentId_academicYearId: { studentId: v.studentId, academicYearId: cls.academicYearId } };
      const before = await tx.enrolment.findUnique({ where: key });
      await tx.enrolment.upsert({
        where: key,
        create: { studentId: v.studentId, academicYearId: cls.academicYearId, classId: cls.id, createdById: user.id },
        update: { classId: cls.id, status: "ACTIVE", updatedById: user.id },
      });
      await writeAudit(tx, {
        userId: user.id,
        action: before ? "enrolment.change" : "enrolment.create",
        entity: "Enrolment",
        entityId: before?.id ?? null,
        summary: `Student ${student.admissionNo} placed in ${cls.grade.level}-${cls.name}`,
        before: before ? { classId: before.classId } : undefined,
        after: { classId: cls.id, academicYearId: cls.academicYearId },
      });
    });
    revalidatePath(`/students/${v.studentId}`);
    revalidatePath("/students");
    return { ok: true, message: "Class saved." };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Leaving (R-03). The certificate itself is built in Phase 7 ─────────────

export async function recordLeaving(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const v = leavingSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const student = await tx.student.findFirst({ where: { id: v.studentId, deletedAt: null } });
      if (!student) throw new UserFacingError("Student not found.");
      if (v.leavingDate < student.admissionDate) throw new UserFacingError("Leaving date is before the admission date.");
      await tx.student.update({ where: { id: v.studentId }, data: { leavingDate: v.leavingDate, leavingReason: v.leavingReason, updatedById: user.id } });
      // The latest enrolment is closed; earlier years keep their own outcome.
      const latest = await tx.enrolment.findFirst({ where: { studentId: v.studentId }, orderBy: { academicYear: { year: "desc" } } });
      if (latest && latest.status === "ACTIVE") await tx.enrolment.update({ where: { id: latest.id }, data: { status: "LEFT", updatedById: user.id } });
      await writeAudit(tx, {
        userId: user.id,
        action: "student.leaving",
        entity: "Student",
        entityId: v.studentId,
        summary: `Student ${student.admissionNo} left school`,
        before: { leavingDate: student.leavingDate, leavingReason: student.leavingReason },
        after: { leavingDate: v.leavingDate, leavingReason: v.leavingReason },
      });
    });
    revalidatePath(`/students/${v.studentId}`);
    revalidatePath("/students");
    return { ok: true, message: "Leaving recorded." };
  } catch (err) {
    return actionError(err);
  }
}

export async function clearLeaving(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const { id } = idSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const student = await tx.student.findFirst({ where: { id, deletedAt: null } });
      if (!student?.leavingDate) throw new UserFacingError("This student has no leaving date.");
      await tx.student.update({ where: { id }, data: { leavingDate: null, leavingReason: null, updatedById: user.id } });
      await tx.enrolment.updateMany({ where: { studentId: id, status: "LEFT" }, data: { status: "ACTIVE", updatedById: user.id } });
      await writeAudit(tx, { userId: user.id, action: "student.leaving.clear", entity: "Student", entityId: id, summary: `Leaving date removed for ${student.admissionNo}`, before: { leavingDate: student.leavingDate, leavingReason: student.leavingReason } });
    });
    revalidatePath(`/students/${id}`);
    revalidatePath("/students");
    return { ok: true, message: "Leaving date removed." };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Classes ─────────────

export async function createClass(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const v = classSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const year = await tx.academicYear.upsert({ where: { year: v.year }, create: { year: v.year }, update: {} });
      const grade = await tx.grade.findUniqueOrThrow({ where: { level: v.grade } });
      const dupe = await tx.class.findUnique({ where: { academicYearId_gradeId_name: { academicYearId: year.id, gradeId: grade.id, name: v.name } } });
      if (dupe && !dupe.deletedAt) throw new UserFacingError(`Class ${v.grade}-${v.name} already exists for ${v.year}.`);
      const data = { medium: v.medium, classTeacherId: v.classTeacherId, deletedAt: null };
      const cls = dupe
        ? await tx.class.update({ where: { id: dupe.id }, data })
        : await tx.class.create({ data: { academicYearId: year.id, gradeId: grade.id, name: v.name, ...data } });
      await writeAudit(tx, { userId: user.id, action: "class.create", entity: "Class", entityId: cls.id, summary: `Class ${v.grade}-${v.name} created for ${v.year}`, after: { ...v } });
    });
    revalidatePath("/students/classes");
    return { ok: true, message: "Class created." };
  } catch (err) {
    return actionError(err);
  }
}

export async function setClassTeacher(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const v = classTeacherSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const before = await tx.class.findFirst({ where: { id: v.classId, deletedAt: null } });
      if (!before) throw new UserFacingError("Class not found.");
      await tx.class.update({ where: { id: v.classId }, data: { classTeacherId: v.classTeacherId } });
      await writeAudit(tx, { userId: user.id, action: "class.teacher", entity: "Class", entityId: v.classId, summary: "Class teacher changed", before: { classTeacherId: before.classTeacherId }, after: { classTeacherId: v.classTeacherId } });
    });
    revalidatePath("/students/classes");
    return { ok: true, message: "Class teacher saved." };
  } catch (err) {
    return actionError(err);
  }
}

/** Start a new year's classes from last year's list (same names and teachers, same grade). */
export async function copyClasses(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const v = copyClassesSchema.parse(form(fd));
    if (v.fromYear === v.toYear) throw new UserFacingError("Choose two different years.");
    const created = await db.$transaction(async (tx) => {
      const from = await tx.academicYear.findUnique({ where: { year: v.fromYear } });
      if (!from) throw new UserFacingError(`No classes exist for ${v.fromYear}.`);
      const to = await tx.academicYear.upsert({ where: { year: v.toYear }, create: { year: v.toYear }, update: {} });
      const source = await tx.class.findMany({ where: { academicYearId: from.id, deletedAt: null } });
      let n = 0;
      for (const c of source) {
        const key = { academicYearId_gradeId_name: { academicYearId: to.id, gradeId: c.gradeId, name: c.name } };
        if (await tx.class.findUnique({ where: key })) continue;
        await tx.class.create({ data: { academicYearId: to.id, gradeId: c.gradeId, name: c.name, medium: c.medium, classTeacherId: c.classTeacherId } });
        n++;
      }
      await writeAudit(tx, { userId: user.id, action: "class.copy", entity: "Class", summary: `${n} classes copied from ${v.fromYear} to ${v.toYear}` });
      return n;
    });
    revalidatePath("/students/classes");
    return { ok: true, message: `${created} classes added to ${v.toYear}.` };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Annual promotion (R-02) ─────────────

/**
 * Form fields: fromClassId, toYear, then one `d_<enrolmentId>` radio per student (PROMOTE|REPEAT|LEFT),
 * `promoteTo` (class for those moving up) and `repeatIn` (class for those repeating).
 */
export async function promoteClass(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const v = promotionSchema.parse(form(fd));
    const promoteTo = String(fd.get("promoteTo") ?? "");
    const repeatIn = String(fd.get("repeatIn") ?? "");

    const summary = await db.$transaction(
      async (tx) => {
        const from = await tx.class.findFirst({ where: { id: v.fromClassId, deletedAt: null }, include: { grade: true, academicYear: true } });
        if (!from) throw new UserFacingError("Class not found.");
        if (v.toYear <= from.academicYear.year) throw new UserFacingError("The new year must be after the class's year.");
        const toYear = await tx.academicYear.upsert({ where: { year: v.toYear }, create: { year: v.toYear }, update: {} });

        const enrolments = await tx.enrolment.findMany({
          where: { classId: from.id, status: "ACTIVE" },
          include: { student: { select: { admissionNo: true } } },
        });
        if (enrolments.length === 0) throw new UserFacingError("No active students in this class (already promoted?).");

        const grade = from.grade.level;
        const target = async (id: string, wantGrade: number, label: string) => {
          const c = await tx.class.findFirst({ where: { id, deletedAt: null, academicYearId: toYear.id }, include: { grade: true } });
          if (!c) throw new UserFacingError(`Choose the ${label} class in ${v.toYear}.`);
          if (c.grade.level !== wantGrade) throw new UserFacingError(`The ${label} class must be in Grade ${wantGrade}.`);
          return c;
        };

        const counts = { PROMOTED: 0, REPEATED: 0, LEFT: 0, COMPLETED: 0 };
        let upClass: Awaited<ReturnType<typeof target>> | null = null;
        let sameClass: Awaited<ReturnType<typeof target>> | null = null;

        for (const e of enrolments) {
          const decision = String(fd.get(`d_${e.id}`) ?? "PROMOTE") as PromotionDecision;
          if (!["PROMOTE", "REPEAT", "LEFT"].includes(decision)) throw new UserFacingError("Invalid choice for a student.");
          const step = planStep(grade, decision);
          let nextClassId: string | null = null;
          if (step.nextGrade !== null) {
            if (step.outcome === "PROMOTED") nextClassId = (upClass ??= await target(promoteTo, grade + 1, "promotion")).id;
            else nextClassId = (sameClass ??= await target(repeatIn, grade, "repeat")).id;
          }
          await tx.enrolment.update({ where: { id: e.id }, data: { status: step.outcome, updatedById: user.id } });
          if (nextClassId) {
            await tx.enrolment.upsert({
              where: { studentId_academicYearId: { studentId: e.studentId, academicYearId: toYear.id } },
              create: { studentId: e.studentId, academicYearId: toYear.id, classId: nextClassId, promotedFromId: e.id, createdById: user.id },
              update: { classId: nextClassId, promotedFromId: e.id, status: "ACTIVE", updatedById: user.id },
            });
          }
          if (step.outcome === "LEFT") {
            await tx.student.update({
              where: { id: e.studentId },
              data: { leavingDate: v.leavingDate ?? new Date(Date.UTC(from.academicYear.year, 11, 31)), leavingReason: v.leavingReason ?? "Left school", updatedById: user.id },
            });
          }
          counts[step.outcome]++;
        }

        await writeAudit(tx, {
          userId: user.id,
          action: "class.promote",
          entity: "Class",
          entityId: from.id,
          summary: `Class ${grade}-${from.name} (${from.academicYear.year}) promoted into ${v.toYear}: ${counts.PROMOTED} up, ${counts.REPEATED} repeat, ${counts.LEFT} left, ${counts.COMPLETED} completed`,
          after: counts,
        });
        return counts;
      },
      { timeout: 60_000 },
    );
    revalidatePath("/students");
    revalidatePath("/students/promotion");
    const parts = [`${summary.PROMOTED} promoted`, `${summary.REPEATED} repeating`, `${summary.LEFT} left`, `${summary.COMPLETED} completed Grade 13`].filter((s) => !s.startsWith("0 "));
    return { ok: true, message: `Done: ${parts.join(", ")}.` };
  } catch (err) {
    return actionError(err);
  }
}
