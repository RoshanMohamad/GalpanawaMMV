import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { CAPABILITIES, ROLE_LABEL, type Capability, type Role } from "@/lib/auth/permissions";
import { LOCKOUT } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/domain/dates";
import { ROLES } from "@/lib/validation/settings";
import { createUser, resetPassword, setUserActive, unlockUser } from "../actions";

export const metadata: Metadata = { title: "Users & roles" };

/** Figma 29. Principal only. */
export default async function UsersPage() {
  const me = await requireCapability("admin.users");
  const users = await loadUsers();

  return (
    <div className="flex flex-col gap-5">
      <Card title="User accounts" subtitle={`${users.filter((u) => u.isActive).length} active`}>
        <Table head={["Username", "Name", "Role", "Last sign-in", "Status", "Actions"]}>
          {users.map((u) => {
            const locked = u.isLocked;
            return (
              <tr key={u.id}>
                <td className="font-semibold">{u.username}</td>
                <td>{u.displayName}</td>
                <td>
                  <Pill tone={u.role === "PRINCIPAL" ? "navy" : u.role === "ADMIN_CLERK" ? "navy" : "green"}>{ROLE_LABEL[u.role]}</Pill>
                </td>
                <td className="text-xs">{formatDateTime(u.lastLoginAt)}</td>
                <td>
                  {!u.isActive ? (
                    <Pill>Deactivated</Pill>
                  ) : locked ? (
                    <Pill tone="red">Locked until {formatDateTime(u.lockedUntil)}</Pill>
                  ) : u.mustChangePassword ? (
                    <Pill tone="amber">Must change password</Pill>
                  ) : (
                    <Pill tone="green">Active</Pill>
                  )}
                </td>
                <td>
                  <div className="flex flex-wrap items-start gap-2">
                    {locked && (
                      <ActionForm action={unlockUser} submitLabel="Unlock" variant="secondary" pendingLabel="…">
                        <input type="hidden" name="userId" value={u.id} />
                      </ActionForm>
                    )}
                    {u.isActive && (
                      <ActionForm action={resetPassword} submitLabel="Reset password" variant="secondary" pendingLabel="…" confirm={`Reset the password for ${u.username}? They will be signed out.`}>
                        <input type="hidden" name="userId" value={u.id} />
                      </ActionForm>
                    )}
                    {u.id !== me.id && (
                      <ActionForm
                        action={setUserActive}
                        submitLabel={u.isActive ? "Deactivate" : "Activate"}
                        variant={u.isActive ? "danger" : "secondary"}
                        pendingLabel="…"
                        confirm={u.isActive ? `Deactivate ${u.username}? They will be signed out and cannot sign in.` : undefined}
                      >
                        <input type="hidden" name="userId" value={u.id} />
                        <input type="hidden" name="isActive" value={u.isActive ? "false" : "true"} />
                      </ActionForm>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      </Card>

      <Card title="Add a user" subtitle="A temporary password is created and shown once. The person must change it at first sign-in.">
        <ActionForm action={createUser} submitLabel="Create account" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Username" name="username" hint="Lowercase, e.g. t.nazeera">
              <input id="username" name="username" required autoCapitalize="none" spellCheck={false} className={inputClass} />
            </Field>
            <Field label="Full name" name="displayName">
              <input id="displayName" name="displayName" required className={inputClass} />
            </Field>
            <Field label="Role" name="role">
              <select id="role" name="role" defaultValue="CLASS_TEACHER" className={inputClass}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABEL[r]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <p className="text-xs text-muted">Linking a class teacher to their staff record and class comes with the Staff module (Phase 1).</p>
        </ActionForm>
      </Card>

      <Card title="What each role can do" subtitle="Checked on the server for every action — hiding a button is not security">
        <Table head={["Capability", "Principal", "Admin Clerk", "Class Teacher"]}>
          {(Object.keys(CAPABILITIES) as Capability[]).map((c) => (
            <tr key={c}>
              <td className="font-mono text-xs">{c}</td>
              {(["PRINCIPAL", "ADMIN_CLERK", "CLASS_TEACHER"] as Role[]).map((r) => (
                <td key={r} className={(CAPABILITIES[c] as readonly Role[]).includes(r) ? "font-bold text-brand-green" : "text-muted"}>
                  {(CAPABILITIES[c] as readonly Role[]).includes(r) ? (r === "CLASS_TEACHER" && OWN_SCOPE.has(c) ? "✓ own" : "✓") : "—"}
                </td>
              ))}
            </tr>
          ))}
        </Table>
        <p className="mt-3 text-xs text-muted">
          Sign-in protection: an account locks for {LOCKOUT.minutes} minutes after {LOCKOUT.maxFailures} wrong passwords. Sessions end after 8 hours.
        </p>
      </Card>
    </div>
  );
}

async function loadUsers() {
  const users = await db.user.findMany({
    orderBy: [{ isActive: "desc" }, { role: "asc" }, { username: "asc" }],
    select: { id: true, username: true, displayName: true, role: true, isActive: true, mustChangePassword: true, lockedUntil: true, lastLoginAt: true },
  });
  const now = Date.now();
  return users.map((u) => ({ ...u, isLocked: !!u.lockedUntil && u.lockedUntil.getTime() > now }));
}

const OWN_SCOPE =new Set<Capability>(["records.view", "attendance.mark", "marks.enter", "leave.request"]);
