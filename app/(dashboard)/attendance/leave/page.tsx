import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, StatCard, Table, inputClass } from "@/components/ui";
import { requireUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { leaveDays, monthRange, parseIso, todayIso, toIso } from "@/lib/domain/calendar";
import { formatDate } from "@/lib/domain/dates";
import { loadOverrides } from "@/lib/attendance/queries";
import { approveLeave, rejectLeave, requestLeave, withdrawLeave } from "../actions";

export const metadata: Metadata = { title: "Leave" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** R-15: leave log (Casual, Medical, Duty…), approval by the Principal and a monthly summary. */
export default async function LeavePage({ searchParams }: PageProps<"/attendance/leave">) {
  const user = await requireUser();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(str(sp.month)) ? str(sp.month) : todayIso().slice(0, 7);
  const range = monthRange(month)!;
  const isTeacher = user.role === "CLASS_TEACHER";
  const canApprove = can(user.role, "leave.approve");

  const [types, staff, leaves, overrides] = await Promise.all([
    db.leaveType.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    isTeacher ? Promise.resolve([]) : db.staff.findMany({ where: { deletedAt: null, exitDate: null }, orderBy: { fullName: "asc" } }),
    db.leave.findMany({
      where: { fromDate: { lte: parseIso(range.to)! }, toDate: { gte: parseIso(range.from)! }, ...(isTeacher ? { staffId: user.staffId ?? "none" } : {}) },
      include: { staff: true, leaveType: true },
      orderBy: { fromDate: "desc" },
    }),
    loadOverrides(range.from, range.to),
  ]);

  const rows = leaves.map((l) => {
    const status = l.rejectedAt ? "REJECTED" : l.approvedAt ? "APPROVED" : "PENDING";
    // Count only the days falling inside the month shown.
    const from = toIso(l.fromDate) < range.from ? range.from : toIso(l.fromDate);
    const to = toIso(l.toDate) > range.to ? range.to : toIso(l.toDate);
    return { l, status, days: leaveDays(from, to, l.halfDay, overrides) };
  });
  const approved = rows.filter((r) => r.status === "APPROVED");
  const byType = new Map<string, number>();
  const byStaff = new Map<string, number>();
  for (const r of approved) {
    byType.set(r.l.leaveType.name, (byType.get(r.l.leaveType.name) ?? 0) + r.days);
    byStaff.set(r.l.staff.nameWithInitials ?? r.l.staff.fullName, (byStaff.get(r.l.staff.nameWithInitials ?? r.l.staff.fullName) ?? 0) + r.days);
  }
  const pending = rows.filter((r) => r.status === "PENDING").length;
  const tone = { APPROVED: "green", PENDING: "amber", REJECTED: "red" } as const;

  return (
    <div className="flex flex-col gap-5">
      <Card title="Record leave" subtitle={isTeacher ? "Your request goes to the Principal for approval." : user.role === "PRINCIPAL" ? "Leave you enter is approved straight away." : "Submitted for the Principal's approval."}>
        <ActionForm action={requestLeave} submitLabel="Submit leave" resetOnSuccess>
          <div className="grid gap-3 md:grid-cols-3">
            {!isTeacher && (
              <Field label="Staff member" name="staffId">
                <select name="staffId" required className={inputClass}>
                  <option value="">Choose…</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameWithInitials ?? s.fullName} ({s.staffNo})
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Leave type" name="leaveTypeId">
              <select name="leaveTypeId" required className={inputClass}>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="First day" name="fromDate">
              <input type="date" name="fromDate" required className={inputClass} />
            </Field>
            <Field label="Last day" name="toDate">
              <input type="date" name="toDate" required className={inputClass} />
            </Field>
            <Field label="Reason (optional)" name="reason">
              <input name="reason" maxLength={300} className={inputClass} />
            </Field>
            <label className="flex items-center gap-2 pt-6 text-sm">
              <input type="checkbox" name="halfDay" /> Half day (single day only)
            </label>
          </div>
        </ActionForm>
      </Card>

      <Card>
        <form method="get" className="flex items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Month
            <input type="month" name="month" defaultValue={month} className={inputClass} />
          </label>
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
        </form>
      </Card>

      {!isTeacher && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard title="Approved leave days" value={[...byType.values()].reduce((a, b) => a + b, 0)} note={month} tone="green" />
          <StatCard title="Waiting for approval" value={pending} tone={pending ? "amber" : "muted"} />
          {[...byType.entries()].slice(0, 2).map(([n, d]) => (
            <StatCard key={n} title={n} value={d} note="days" />
          ))}
        </div>
      )}

      <Card title={`Leave · ${month}`}>
        <Table head={["Staff", "Type", "From", "To", "Days", "Status", ""]}>
          {rows.map(({ l, status, days }) => (
            <tr key={l.id}>
              <td>{l.staff.nameWithInitials ?? l.staff.fullName}</td>
              <td>
                {l.leaveType.name}
                {l.halfDay && <span className="text-xs text-muted"> (half day)</span>}
              </td>
              <td>{formatDate(l.fromDate)}</td>
              <td>{formatDate(l.toDate)}</td>
              <td>{days}</td>
              <td>
                <Pill tone={tone[status as keyof typeof tone]}>{status[0] + status.slice(1).toLowerCase()}</Pill>
              </td>
              <td>
                {status === "PENDING" && (
                  <div className="flex gap-2">
                    {canApprove && (
                      <>
                        <ActionForm action={approveLeave} submitLabel="Approve" variant="accent">
                          <input type="hidden" name="id" value={l.id} />
                        </ActionForm>
                        <ActionForm action={rejectLeave} submitLabel="Reject" variant="danger" confirm="Reject this leave request?">
                          <input type="hidden" name="id" value={l.id} />
                        </ActionForm>
                      </>
                    )}
                    {(!isTeacher || l.staffId === user.staffId) && (
                      <ActionForm action={withdrawLeave} submitLabel="Withdraw" variant="secondary" confirm="Withdraw this request?">
                        <input type="hidden" name="id" value={l.id} />
                      </ActionForm>
                    )}
                  </div>
                )}
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={7} className="text-muted">
                No leave in this month.
              </td>
            </tr>
          )}
        </Table>
      </Card>

      {!isTeacher && byStaff.size > 0 && (
        <Card title="Monthly summary by staff" subtitle="Approved leave days in school days only">
          <Table head={["Staff", "Days"]}>
            {[...byStaff.entries()].sort((a, b) => b[1] - a[1]).map(([n, d]) => (
              <tr key={n}>
                <td>{n}</td>
                <td>{d}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </div>
  );
}
