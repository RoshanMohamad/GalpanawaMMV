import "server-only";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { CurrentUser } from "@/lib/auth/current-user";
import { isScopedToOwnClass } from "@/lib/auth/permissions";

/**
 * Class Teachers only see students enrolled in a class they teach (CLAUDE.md §7).
 * Returns a Student filter to AND into every student query; empty for Principal / Admin Clerk.
 */
export function studentScope(user: CurrentUser): Prisma.StudentWhereInput {
  if (!isScopedToOwnClass(user.role)) return {};
  if (!user.staffId) return { id: "__none__" }; // a teacher account not linked to a staff record sees nothing
  return { enrolments: { some: { class: { classTeacherId: user.staffId } } } };
}

/** Same rule for class pickers: a Class Teacher may only act on their own classes. */
export function classScope(user: CurrentUser): Prisma.ClassWhereInput {
  if (!isScopedToOwnClass(user.role)) return {};
  return { classTeacherId: user.staffId ?? "__none__" };
}
