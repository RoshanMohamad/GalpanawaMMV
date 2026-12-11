"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { idSchema, qualificationSchema, staffExitSchema, staffPromotionSchema, staffSchema } from "@/lib/validation/registry";

const form = (fd: FormData) => Object.fromEntries(fd.entries());

async function assertUnique(v: { staffNo: string; nic: string }, exceptId?: string) {
  const byNo = await db.staff.findUnique({ where: { staffNo: v.staffNo }, select: { id: true } });
  if (byNo && byNo.id !== exceptId) throw new UserFacingError(`Staff number ${v.staffNo} is already used.`);
  const byNic = await db.staff.findFirst({ where: { nicNormalized: v.nic, deletedAt: null, NOT: exceptId ? { id: exceptId } : undefined }, select: { staffNo: true } });
  if (byNic) throw new UserFacingError(`This NIC already belongs to staff ${byNic.staffNo}.`);
}

export async function createStaff(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await authorize("registry.edit");
    const v = staffSchema.parse(form(fd));
    await assertUnique(v);
    id = await db.$transaction(async (tx) => {
      const s = await tx.staff.create({ data: { ...v, nicNormalized: v.nic, createdById: user.id, updatedById: user.id } });
      await writeAudit(tx, { userId: user.id, action: "staff.create", entity: "Staff", entityId: s.id, summary: `Staff ${v.staffNo} added`, after: { staffNo: v.staffNo, type: v.type } });
      return s.id;
    });
    revalidatePath("/staff");
  } catch (err) {
    return actionError(err);
  }
  redirect(`/staff/${id}`);
}

export async function updateStaff(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const { id } = idSchema.parse(form(fd));
    const v = staffSchema.parse(form(fd));
    await assertUnique(v, id);
    await db.$transaction(async (tx) => {
      const before = await tx.staff.findFirst({ where: { id, deletedAt: null } });
      if (!before) throw new UserFacingError("Staff member not found.");
      await tx.staff.update({ where: { id }, data: { ...v, nicNormalized: v.nic, updatedById: user.id } });
      await writeAudit(tx, {
        userId: user.id,
        action: "staff.update",
        entity: "Staff",
        entityId: id,
        summary: `Staff ${v.staffNo} details edited`,
        before: Object.fromEntries(Object.keys(v).map((k) => [k, (before as Record<string, unknown>)[k]])),
        after: v,
      });
    });
    revalidatePath(`/staff/${id}`);
    revalidatePath("/staff");
    return { ok: true, message: "Staff saved." };
  } catch (err) {
    return actionError(err);
  }
}

export async function addQualification(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const v = qualificationSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const q = await tx.qualification.create({ data: v });
      await writeAudit(tx, { userId: user.id, action: "staff.qualification.add", entity: "Qualification", entityId: q.id, summary: `Qualification added to staff ${v.staffId}`, after: { kind: v.kind, title: v.title } });
    });
    revalidatePath(`/staff/${v.staffId}`);
    return { ok: true, message: "Qualification added." };
  } catch (err) {
    return actionError(err);
  }
}

export async function removeQualification(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const { id } = idSchema.parse(form(fd));
    const q = await db.qualification.findFirst({ where: { id, deletedAt: null } });
    if (!q) throw new UserFacingError("Qualification not found.");
    await db.$transaction(async (tx) => {
      await tx.qualification.update({ where: { id }, data: { deletedAt: new Date() } });
      await writeAudit(tx, { userId: user.id, action: "staff.qualification.remove", entity: "Qualification", entityId: id, summary: `Qualification removed from staff ${q.staffId}`, before: { title: q.title } });
    });
    revalidatePath(`/staff/${q.staffId}`);
    return { ok: true, message: "Removed." };
  } catch (err) {
    return actionError(err);
  }
}

/** R-05: promotion history. Also updates the staff member's current service grade. */
export async function addStaffPromotion(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const v = staffPromotionSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const p = await tx.staffPromotion.create({ data: v });
      const latest = await tx.staffPromotion.findFirst({ where: { staffId: v.staffId }, orderBy: { effectiveDate: "desc" } });
      if (latest?.id === p.id) await tx.staff.update({ where: { id: v.staffId }, data: { serviceGrade: v.toGrade, updatedById: user.id } });
      await writeAudit(tx, { userId: user.id, action: "staff.promotion.add", entity: "StaffPromotion", entityId: p.id, summary: `Promotion ${v.fromGrade} → ${v.toGrade}`, after: v });
    });
    revalidatePath(`/staff/${v.staffId}`);
    return { ok: true, message: "Promotion recorded." };
  } catch (err) {
    return actionError(err);
  }
}

export async function recordStaffExit(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const v = staffExitSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const s = await tx.staff.findFirst({ where: { id: v.staffId, deletedAt: null } });
      if (!s) throw new UserFacingError("Staff member not found.");
      await tx.staff.update({ where: { id: v.staffId }, data: { exitDate: v.exitDate, exitType: v.exitType, updatedById: user.id } });
      // A departed teacher can no longer sign in or be a class teacher.
      await tx.user.updateMany({ where: { staffId: v.staffId }, data: { isActive: false } });
      await tx.class.updateMany({ where: { classTeacherId: v.staffId, academicYear: { isCurrent: true } }, data: { classTeacherId: null } });
      await writeAudit(tx, { userId: user.id, action: "staff.exit", entity: "Staff", entityId: v.staffId, summary: `Staff ${s.staffNo}: ${v.exitType.toLowerCase()} on ${v.exitDate.toISOString().slice(0, 10)}`, after: v });
    });
    revalidatePath(`/staff/${v.staffId}`);
    revalidatePath("/staff");
    return { ok: true, message: "Exit recorded." };
  } catch (err) {
    return actionError(err);
  }
}

export async function clearStaffExit(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("registry.edit");
    const { id } = idSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const s = await tx.staff.findFirst({ where: { id, deletedAt: null } });
      if (!s?.exitDate) throw new UserFacingError("This staff member has not exited.");
      await tx.staff.update({ where: { id }, data: { exitDate: null, exitType: null, updatedById: user.id } });
      await writeAudit(tx, { userId: user.id, action: "staff.exit.clear", entity: "Staff", entityId: id, summary: `Exit removed for staff ${s.staffNo}`, before: { exitDate: s.exitDate, exitType: s.exitType } });
    });
    revalidatePath(`/staff/${id}`);
    revalidatePath("/staff");
    return { ok: true, message: "Exit removed. Re-activate their user account in Settings if needed." };
  } catch (err) {
    return actionError(err);
  }
}
