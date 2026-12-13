import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { CAPABILITIES, ROLE_LABEL, type Capability, type Role } from "@/lib/auth/permissions";
import { LOCKOUT } from "@/lib/auth/rate-limit";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/domain/dates";
import { ROLES } from "@/lib/validation/settings";
import { createUser, linkUserStaff, resetPassword, setUserActive, unlockUser } from "../actions";

export const metadata: Metadata = { title: "Users & roles" };

/** Figma 29. Principal only. */
export default async function UsersPage() {
  const me = await requireCapability("admin.users");
  const [users, staff] = await Promise.all([loadUsers(), loadStaffOptions()]);
  const freeStaff = staff.filter((s) => !s.linkedUserId);

  return (
    <div className="flex flex-col gap-5">
      <Card title="User accounts" subtitle={`${users.filter((u) => u.isActive).length} active`}>
        <Table head={["Username", "Name", "Role", "Staff record", "Last sign-in", "Status", "Actions"]}>
          {users.map((u) => {
            const locked = u.isLocked;
            return (
              <tr key={u.id}>
                <td className="font-semibold">{u.username}</td>
                <td>{u.displayName}</td>
                <td>
                  <Pill tone={u.role === "PRINCIPAL" ? "navy" : u.role === "ADMIN_CLERK" ? "navy" : "green"}>{ROLE_LABEL[u.role]}</Pill>
                </td>
                <td className="min-w-80">
                  {u.staff ? (
                    <p className="mb-1 text-xs">
                      <span className="font-semibold">{u.staff.staffNo}</span> {u.staff.nameWithInitials ?? u.staff.fullName}
                      {u.staff.classes.length > 0 ? <span className="text-muted"> · class teacher of {u.staff.classes.join(", ")}</span> : u.role === "CLASS_TEACHER" ? <span className="text-warn"> · not class teacher of any class this year</span> : null}
                    </p>
                  ) : (
                    <p className={u.role === "CLASS_TEACHER" ? "mb-1 text-xs font-semibold text-danger" : "mb-1 text-xs text-muted"}>{u.role === "CLASS_TEACHER" ? "Not linked — sees no class" : "Not linked"}</p>
                  )}
                  {u.isActive && (
                    <ActionForm action={linkUserStaff} submitLabel="Save" variant="secondary" pendingLabel="…" inline>
                      <input type="hidden" name="userId" value={u.id} />
                      <span className="w-52">
                      <select name="staffId" defaultValue={u.staff?.id ?? ""} aria-label={`Staff record for ${u.username}`} className={inputClass}>
                        {u.role !== "CLASS_TEACHER" && <option value="">— Not linked —</option>}
                        {u.role === "CLASS_TEACHER" && !u.staff && <option value="">Choose a staff member…</option>}
                        {staff
                          .filter((s) => !s.linkedUserId || s.linkedUserId === u.id)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                      </select>
                      </span>
                    </ActionForm>
                  )}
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
            <Field label="Staff record" name="staffId" hint="Required for a Class Teacher. Set who is class teacher of each class under Students › Classes.">
              <select id="staffId" name="staffId" defaultValue="" className={inputClass}>
                <option value="">— Not linked —</option>
                {freeStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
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
    select: {
      id: true,
      username: true,
      displayName: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      lockedUntil: true,
      lastLoginAt: true,
      staff: {
        select: {
          id: true,
          staffNo: true,
          fullName: true,
          nameWithInitials: true,
          classesTaught: { where: { deletedAt: null, academicYear: { isCurrent: true } }, select: { name: true, grade: { select: { level: true } } } },
        },
      },
    },
  });
  const now = Date.now();
  return users.map((u) => ({
    ...u,
    isLocked: !!u.lockedUntil && u.lockedUntil.getTime() > now,
    staff: u.staff && { ...u.staff, classes: u.staff.classesTaught.map((c) => `${c.grade.level}-${c.name}`) },
  }));
}

/** Serving staff, for linking accounts. Shows who already has an account. */
async function loadStaffOptions() {
  const staff = await db.staff.findMany({
    where: { deletedAt: null, exitDate: null },
    orderBy: [{ type: "asc" }, { fullName: "asc" }],
    select: { id: true, staffNo: true, fullName: true, type: true, user: { select: { id: true } } },
  });
  return staff.map((s) => ({ id: s.id, label: `${s.staffNo} — ${s.fullName}${s.type === "NON_TEACHING" ? " (non-teaching)" : ""}`, linkedUserId: s.user?.id ?? null }));
}

const OWN_SCOPE = new Set<Capability>(["records.view", "attendance.mark", "marks.enter", "leave.request"]);
