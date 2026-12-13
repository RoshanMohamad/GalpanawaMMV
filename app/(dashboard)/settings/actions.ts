"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { generateTempPassword, hashPassword } from "@/lib/auth/password";
import { ROLE_LABEL } from "@/lib/auth/permissions";
import { destroyAllSessionsFor } from "@/lib/auth/session";
import { validateScale } from "@/lib/domain/grading";
import {
  createUserSchema,
  linkStaffSchema,
  cutoffSchema,
  gradeScaleSchema,
  namedItemSchema,
  olRuleSchema,
  periodConfigSchema,
  rulesSchema,
  toggleSchema,
  userIdSchema,
} from "@/lib/validation/settings";

const form = (fd: FormData) => Object.fromEntries(fd.entries());

// ───────────── Grade bands (versioned by year) ─────────────

export async function saveGradeScale(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const v = gradeScaleSchema.parse(form(fd));
    const bands = [
      { grade: "A", minMark: v.A },
      { grade: "B", minMark: v.B },
      { grade: "C", minMark: v.C },
      { grade: "S", minMark: v.S },
      { grade: "W", minMark: 0 },
    ];
    validateScale(bands);

    await db.$transaction(async (tx) => {
      const before = await tx.gradeScale.findMany({ where: { effectiveFromYear: v.effectiveFromYear }, orderBy: { minMark: "desc" } });
      for (const b of bands) {
        await tx.gradeScale.upsert({
          where: { effectiveFromYear_grade: { effectiveFromYear: v.effectiveFromYear, grade: b.grade } },
          create: { effectiveFromYear: v.effectiveFromYear, ...b },
          update: { minMark: b.minMark },
        });
      }
      await writeAudit(tx, {
        userId: user.id,
        action: before.length ? "settings.gradeScale.update" : "settings.gradeScale.create",
        entity: "GradeScale",
        entityId: String(v.effectiveFromYear),
        summary: `Grade bands from ${v.effectiveFromYear}: A≥${v.A} B≥${v.B} C≥${v.C} S≥${v.S}`,
        before: before.map(({ grade, minMark }) => ({ grade, minMark })),
        after: bands,
      });
    });
    revalidatePath("/settings/grade-bands");
    return { ok: true, message: `Grade bands from ${v.effectiveFromYear} saved.` };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Attendance & exam rules ─────────────

export async function saveRules(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const v = rulesSchema.parse(form(fd));
    const values = {
      "attendance.lateCountsAsPresent": v.lateCountsAsPresent === "on",
      "exams.flagAbsentOnRankLists": v.flagAbsentOnRankLists === "on",
    };
    await db.$transaction(async (tx) => {
      const before = await tx.appSetting.findMany({ where: { key: { in: Object.keys(values) } } });
      for (const [key, value] of Object.entries(values)) {
        await tx.appSetting.upsert({ where: { key }, create: { key, value, updatedById: user.id }, update: { value, updatedById: user.id } });
      }
      await writeAudit(tx, {
        userId: user.id,
        action: "settings.rules.update",
        entity: "AppSetting",
        summary: "Attendance and exam rules updated",
        before: Object.fromEntries(before.map((r) => [r.key, r.value])),
        after: values,
      });
    });
    revalidatePath("/settings/rules");
    return { ok: true, message: "Rules saved." };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Periods & timetable ─────────────

export async function savePeriodConfig(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const v = periodConfigSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const overlap = await tx.periodConfig.findFirst({
        // Another range in the same year that overlaps [gradeFrom, gradeTo]
        where: {
          effectiveFromYear: v.effectiveFromYear,
          gradeFrom: { not: v.gradeFrom, lte: v.gradeTo },
          gradeTo: { gte: v.gradeFrom },
        },
      });
      if (overlap) throw new UserFacingError(`Grades ${overlap.gradeFrom}–${overlap.gradeTo} already have a setting from ${v.effectiveFromYear}.`);
      const key = { effectiveFromYear_gradeFrom: { effectiveFromYear: v.effectiveFromYear, gradeFrom: v.gradeFrom } };
      const before = await tx.periodConfig.findUnique({ where: key });
      const saved = await tx.periodConfig.upsert({ where: key, create: v, update: v });
      await writeAudit(tx, {
        userId: user.id,
        action: before ? "settings.periods.update" : "settings.periods.create",
        entity: "PeriodConfig",
        entityId: saved.id,
        summary: `Grades ${v.gradeFrom}–${v.gradeTo} from ${v.effectiveFromYear}: ${v.daysPerWeek} days × ${v.periodsPerDay} periods`,
        before,
        after: v,
      });
    });
    revalidatePath("/settings/periods");
    return { ok: true, message: "Periods saved." };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Leave types & A/L streams (simple named lists) ─────────────

export async function addLeaveType(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return addNamed("leaveType", fd);
}
export async function toggleLeaveType(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return toggleNamed("leaveType", fd);
}
export async function addStream(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return addNamed("alStream", fd);
}
export async function toggleStream(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return toggleNamed("alStream", fd);
}

const NAMED = {
  leaveType: { entity: "LeaveType", label: "Leave type", path: "/settings/leave-types" },
  alStream: { entity: "ALStream", label: "A/L stream", path: "/settings/streams" },
} as const;

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/**
 * LeaveType and ALStream have the same columns (id, name, isActive, sortOrder), so one code path serves both.
 * The cast is safe because only those shared columns are used.
 */
function namedDelegate(tx: Tx, kind: keyof typeof NAMED): Tx["leaveType"] {
  return kind === "leaveType" ? tx.leaveType : (tx.aLStream as unknown as Tx["leaveType"]);
}

async function addNamed(kind: keyof typeof NAMED, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const { name } = namedItemSchema.parse(form(fd));
    const meta = NAMED[kind];
    await db.$transaction(async (tx) => {
      const delegate = namedDelegate(tx, kind);
      const exists = await delegate.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
      if (exists) throw new UserFacingError(`“${name}” already exists.`);
      const count = await delegate.count();
      const created = await delegate.create({ data: { name, sortOrder: count } });
      await writeAudit(tx, { userId: user.id, action: `settings.${kind}.create`, entity: meta.entity, entityId: created.id, summary: `${meta.label} added: ${name}`, after: { name } });
    });
    revalidatePath(meta.path);
    return { ok: true, message: `${meta.label} “${name}” added.` };
  } catch (err) {
    return actionError(err);
  }
}

async function toggleNamed(kind: keyof typeof NAMED, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const { id, isActive } = toggleSchema.parse(form(fd));
    const meta = NAMED[kind];
    const active = isActive === "true";
    await db.$transaction(async (tx) => {
      const delegate = namedDelegate(tx, kind);
      const before = await delegate.findUniqueOrThrow({ where: { id } });
      await delegate.update({ where: { id }, data: { isActive: active } });
      await writeAudit(tx, {
        userId: user.id,
        action: `settings.${kind}.${active ? "enable" : "disable"}`,
        entity: meta.entity,
        entityId: id,
        summary: `${meta.label} ${active ? "enabled" : "disabled"}: ${before.name}`,
        before: { isActive: before.isActive },
        after: { isActive: active },
      });
    });
    revalidatePath(meta.path);
    return { ok: true };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── O/L → A/L qualification rule ─────────────

export async function saveOlRule(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const v = olRuleSchema.parse(form(fd));
    if (v.minCredits > v.minPasses) throw new UserFacingError("Credit passes cannot be more than the total passes.");
    const data = {
      effectiveFromYear: v.effectiveFromYear,
      minPasses: v.minPasses,
      minCredits: v.minCredits,
      requireFirstLanguage: v.requireFirstLanguage === "on",
      requireMathematics: v.requireMathematics === "on",
      notes: v.notes || null,
    };
    await db.$transaction(async (tx) => {
      const before = await tx.oLQualificationRule.findUnique({ where: { effectiveFromYear: v.effectiveFromYear } });
      const saved = await tx.oLQualificationRule.upsert({ where: { effectiveFromYear: v.effectiveFromYear }, create: data, update: data });
      await writeAudit(tx, {
        userId: user.id,
        action: before ? "settings.olRule.update" : "settings.olRule.create",
        entity: "OLQualificationRule",
        entityId: saved.id,
        summary: `O/L rule from ${v.effectiveFromYear}: ${data.minPasses} passes, ${data.minCredits} credits`,
        before,
        after: data,
      });
    });
    revalidatePath("/settings/ol-rule");
    return { ok: true, message: `O/L rule from ${v.effectiveFromYear} saved.` };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Scholarship cut-offs ─────────────

export async function saveCutoff(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("admin.settings");
    const v = cutoffSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const key = { year_district_medium: { year: v.year, district: v.district, medium: v.medium } };
      const before = await tx.scholarshipCutoff.findUnique({ where: key });
      const saved = await tx.scholarshipCutoff.upsert({ where: key, create: v, update: { cutoff: v.cutoff } });
      await writeAudit(tx, {
        userId: user.id,
        action: before ? "settings.cutoff.update" : "settings.cutoff.create",
        entity: "ScholarshipCutoff",
        entityId: saved.id,
        summary: `Scholarship cut-off ${v.year} · ${v.district} · ${v.medium}: ${v.cutoff}`,
        before: before ? { cutoff: before.cutoff } : undefined,
        after: v,
      });
    });
    revalidatePath("/settings/scholarship-cutoffs");
    return { ok: true, message: "Cut-off saved." };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Users & roles (Principal only) ─────────────

export async function createUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const actor = await authorize("admin.users");
    const v = createUserSchema.parse(form(fd));
    const temp = generateTempPassword();
    const passwordHash = await hashPassword(temp);
    await db.$transaction(async (tx) => {
      if (await tx.user.findUnique({ where: { username: v.username } })) {
        throw new UserFacingError(`The username “${v.username}” is already taken.`);
      }
      const staff = v.staffId ? await linkableStaff(tx, v.staffId) : null;
      const created = await tx.user.create({
        data: { ...v, passwordHash, mustChangePassword: true, createdById: actor.id, updatedById: actor.id },
      });
      await writeAudit(tx, {
        userId: actor.id,
        action: "user.create",
        entity: "User",
        entityId: created.id,
        summary: `User ${v.username} created as ${ROLE_LABEL[v.role]}${staff ? `, linked to staff ${staff.staffNo}` : ""}`,
        after: { username: v.username, displayName: v.displayName, role: v.role, staffNo: staff?.staffNo ?? null },
      });
    });
    revalidatePath("/settings/users");
    return { ok: true, message: `Account created. Temporary password for ${v.username}: ${temp} — give it to them privately; it is shown only once.` };
  } catch (err) {
    return actionError(err);
  }
}

/** Staff record an account may be linked to: exists, still serving, and not already linked to another account. */
async function linkableStaff(tx: Prisma.TransactionClient, staffId: string, exceptUserId?: string) {
  const staff = await tx.staff.findFirst({ where: { id: staffId, deletedAt: null }, include: { user: { select: { id: true, username: true } } } });
  if (!staff) throw new UserFacingError("That staff record was not found.");
  if (staff.exitDate) throw new UserFacingError(`${staff.fullName} has left the school (${staff.exitType?.toLowerCase() ?? "exit"}), so the account cannot be linked.`);
  if (staff.user && staff.user.id !== exceptUserId) throw new UserFacingError(`${staff.fullName} is already linked to the account “${staff.user.username}”.`);
  return staff;
}

/** Link an account to its staff record (or unlink). A Class Teacher sees only classes where that staff member is class teacher. */
export async function linkUserStaff(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const actor = await authorize("admin.users");
    const v = linkStaffSchema.parse(form(fd));
    const target = await db.$transaction(async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: v.userId }, include: { staff: { select: { staffNo: true } } } });
      if (!v.staffId && before.role === "CLASS_TEACHER") throw new UserFacingError("A Class Teacher account must stay linked to a staff record. Deactivate the account instead.");
      const staff = v.staffId ? await linkableStaff(tx, v.staffId, v.userId) : null;
      if ((before.staffId ?? null) === (v.staffId ?? null)) return { username: before.username, changed: false };
      await tx.user.update({ where: { id: v.userId }, data: { staffId: v.staffId, updatedById: actor.id } });
      await writeAudit(tx, {
        userId: actor.id,
        action: "user.linkStaff",
        entity: "User",
        entityId: v.userId,
        summary: staff ? `${before.username} linked to staff ${staff.staffNo}` : `${before.username} unlinked from staff ${before.staff?.staffNo ?? ""}`.trim(),
        before: { staffNo: before.staff?.staffNo ?? null },
        after: { staffNo: staff?.staffNo ?? null },
      });
      return { username: before.username, changed: true };
    });
    revalidatePath("/settings/users");
    return { ok: true, message: target.changed ? `Staff record for ${target.username} saved.` : "No change." };
  } catch (err) {
    return actionError(err);
  }
}

export async function resetPassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const actor = await authorize("admin.users");
    const { userId } = userIdSchema.parse(form(fd));
    const temp = generateTempPassword();
    const passwordHash = await hashPassword(temp);
    const target = await db.$transaction(async (tx) => {
      const t = await tx.user.update({
        where: { id: userId },
        data: { passwordHash, mustChangePassword: true, failedLoginCount: 0, lockedUntil: null, updatedById: actor.id },
      });
      await writeAudit(tx, { userId: actor.id, action: "user.passwordReset", entity: "User", entityId: userId, summary: `Password reset for ${t.username}` });
      return t;
    });
    await destroyAllSessionsFor(userId);
    revalidatePath("/settings/users");
    return { ok: true, message: `New temporary password for ${target.username}: ${temp} — shown only once.` };
  } catch (err) {
    return actionError(err);
  }
}

export async function unlockUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const actor = await authorize("admin.users");
    const { userId } = userIdSchema.parse(form(fd));
    await db.$transaction(async (tx) => {
      const t = await tx.user.update({ where: { id: userId }, data: { failedLoginCount: 0, lockedUntil: null, updatedById: actor.id } });
      await writeAudit(tx, { userId: actor.id, action: "user.unlock", entity: "User", entityId: userId, summary: `${t.username} unlocked` });
    });
    revalidatePath("/settings/users");
    return { ok: true, message: "Account unlocked." };
  } catch (err) {
    return actionError(err);
  }
}

export async function setUserActive(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const actor = await authorize("admin.users");
    const { userId } = userIdSchema.parse(form(fd));
    const active = fd.get("isActive") === "true";
    if (userId === actor.id && !active) throw new UserFacingError("You cannot deactivate your own account.");
    await db.$transaction(async (tx) => {
      const t = await tx.user.update({ where: { id: userId }, data: { isActive: active, updatedById: actor.id } });
      if (!active && t.role === "PRINCIPAL") {
        const others = await tx.user.count({ where: { role: "PRINCIPAL", isActive: true } });
        if (others === 0) throw new UserFacingError("At least one active Principal account is required.");
      }
      await writeAudit(tx, {
        userId: actor.id,
        action: active ? "user.activate" : "user.deactivate",
        entity: "User",
        entityId: userId,
        summary: `${t.username} ${active ? "activated" : "deactivated"}`,
        after: { isActive: active },
      });
    });
    if (!active) await destroyAllSessionsFor(userId);
    revalidatePath("/settings/users");
    return { ok: true, message: active ? "Account activated." : "Account deactivated and signed out." };
  } catch (err) {
    return actionError(err);
  }
}
