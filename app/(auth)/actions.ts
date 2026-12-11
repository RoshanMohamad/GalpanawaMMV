"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, type ActionState } from "@/lib/actions";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "@/lib/auth/password";
import { checkLoginRate, LOCKOUT } from "@/lib/auth/rate-limit";
import { createSession, destroyAllSessionsFor, destroySession } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/domain/dates";
import { changePasswordSchema, loginSchema } from "@/lib/validation/auth";

const WRONG = "Wrong username or password.";

export async function login(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const h = await headers();
  const ip = h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkLoginRate(ip);
  if (!rate.allowed) {
    return { error: `Too many sign-in attempts from this device. Try again in ${rate.retryAfterMinutes} minutes.` };
  }

  const parsed = loginSchema.safeParse({ username: formData.get("username"), password: formData.get("password") });
  if (!parsed.success) return actionError(parsed.error);
  const { username, password } = parsed.data;

  const user = await db.user.findUnique({ where: { username } });
  if (!user || !user.isActive) {
    await verifyAgainstDummy(password);
    return { error: WRONG };
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    return {
      error: `This account is locked until ${formatDateTime(user.lockedUntil)} after too many wrong passwords. The Principal can unlock it sooner.`,
    };
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    const failures = user.failedLoginCount + 1;
    if (failures >= LOCKOUT.maxFailures) {
      const lockedUntil = new Date(Date.now() + LOCKOUT.minutes * 60 * 1000);
      await db.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil } });
        await writeAudit(tx, {
          userId: null,
          action: "user.locked",
          entity: "User",
          entityId: user.id,
          summary: `${user.username} locked after ${LOCKOUT.maxFailures} failed sign-ins`,
        });
      });
    } else {
      await db.user.update({ where: { id: user.id }, data: { failedLoginCount: failures } });
    }
    return { error: WRONG };
  }

  await db.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await createSession(user.id, h.get("user-agent"));
  redirect(user.mustChangePassword ? "/change-password" : "/");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}

export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return actionError(parsed.error);
  const { currentPassword, newPassword } = parsed.data;

  if (newPassword.toLowerCase().includes(user.username.toLowerCase())) {
    return { fieldErrors: { newPassword: ["Do not include your username in the password"] } };
  }

  const record = await db.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(currentPassword, record.passwordHash))) {
    return { fieldErrors: { currentPassword: ["Current password is not correct"] } };
  }

  const passwordHash = await hashPassword(newPassword);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false, updatedById: user.id } });
    await writeAudit(tx, {
      userId: user.id,
      action: "user.passwordChange",
      entity: "User",
      entityId: user.id,
      summary: `${user.username} changed their password`,
    });
  });
  await destroyAllSessionsFor(user.id, true);
  redirect("/");
}
