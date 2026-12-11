import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { readSession } from "@/lib/auth/session";
import { can, type Capability, type Role } from "@/lib/auth/permissions";

export type CurrentUser = {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  staffId: string | null;
  mustChangePassword: boolean;
};

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await readSession();
  if (!session) return null;
  const u = session.user;
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    staffId: u.staffId,
    mustChangePassword: u.mustChangePassword,
  };
});

/** For pages: signed-in user, or redirect to /login. Users with a temporary password go to /change-password first. */
export async function requireUser(opts: { allowPasswordChange?: boolean } = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts.allowPasswordChange) redirect("/change-password");
  return user;
}

/** For pages: require a capability, otherwise show the dashboard. */
export async function requireCapability(capability: Capability): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.role, capability)) redirect("/?denied=1");
  return user;
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission to do this.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/** For server actions: throws instead of redirecting, so the action can return a clean error. */
export async function authorize(capability: Capability): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword) throw new ForbiddenError("Please sign in again.");
  if (!can(user.role, capability)) throw new ForbiddenError();
  return user;
}
