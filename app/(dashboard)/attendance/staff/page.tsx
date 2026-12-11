import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { monthRange, parseIso, todayIso } from "@/lib/domain/calendar";
import { summariseStaff, type StaffStatus } from "@/lib/domain/staffAttendance";
import { saveStaffDay } from "../actions";

export const metadata: Metadata = { title: "Staff arrival" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
const OPTIONS: [StaffStatus, string][] = [["PRESENT", "Present"], ["LATE", "Late"], ["ON_LEAVE", "On leave"], ["ABSENT", "Absent"]];

/** R-14: daily arrival/departure log and a monthly summary. Approved leave pre-fills "On leave". */
export default async function StaffAttendancePage({ searchParams }: PageProps<"/attendance/staff">) {
  await requireCapability("staffAttendance.enter");
  const sp = await searchParams;
  const today = todayIso();
  const date = parseIso(str(sp.date)) && str(sp.date) <= today ? str(sp.date) : today;
  const month = /^\d{4}-\d{2}$/.test(str(sp.month)) ? str(sp.month) : date.slice(0, 7);
  const when = parseIso(date)!;
  const range = monthRange(month)!;

  const [staff, rows, leaves, monthRows] = await Promise.all([
    db.staff.findMany({ where: { deletedAt: null, exitDate: null }, orderBy: { fullName: "asc" } }),
    db.staffAttendance.findMany({ where: { date: when } }),
    db.leave.findMany({ where: { approvedAt: { not: null }, rejectedAt: null, fromDate: { lte: when }, toDate: { gte: when } } }),
    db.staffAttendance.findMany({ where: { date: { gte: parseIso(range.from)!, lte: parseIso(range.to)! } } }),
  ]);
  const byStaff = new Map(rows.map((r) => [r.staffId, r]));
  const onLeave = new Set(leaves.map((l) => l.staffId));
  const monthByStaff = new Map<string, StaffStatus[]>();
  for (const r of monthRows) (monthByStaff.get(r.staffId) ?? monthByStaff.set(r.staffId, []).get(r.staffId)!).push(r.status);

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Date
            <input type="date" name="date" defaultValue={date} max={today} className={inputClass} />
          </label>
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
        </form>
      </Card>
      <Card title={`Arrival and departure · ${date}`} subtitle="Leave a row blank if not recorded. Times are 24-hour, like 07:25.">
        <ActionForm action={saveStaffDay} submitLabel="Save staff attendance">
          <input type="hidden" name="date" value={date} />
          <Table head={["Staff", "Status", "Arrived", "Left"]}>
            {staff.map((s) => {
              const r = byStaff.get(s.id);
              const status = r?.status ?? (onLeave.has(s.id) ? "ON_LEAVE" : "");
              return (
                <tr key={s.id}>
                  <td>
                    <span className="font-medium">{s.nameWithInitials ?? s.fullName}</span> <span className="font-mono text-[11px] text-muted">{s.staffNo}</span>
                  </td>
                  <td>
                    <select name={`st_${s.id}`} defaultValue={status} className={inputClass}>
                      <option value="">—</option>
                      {OPTIONS.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input name={`in_${s.id}`} defaultValue={r?.arrivalTime ?? ""} placeholder="07:25" className={`${inputClass} w-24`} />
                  </td>
                  <td>
                    <input name={`out_${s.id}`} defaultValue={r?.departureTime ?? ""} placeholder="14:30" className={`${inputClass} w-24`} />
                  </td>
                </tr>
              );
            })}
          </Table>
        </ActionForm>
      </Card>
      <Card title={`Monthly summary · ${month}`}>
        <form method="get" className="mb-3 flex items-end gap-3">
          <input type="hidden" name="date" value={date} />
          <input type="month" name="month" defaultValue={month} className={inputClass} />
          <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
        </form>
        <Table head={["Staff", "Recorded days", "Present", "Late", "On leave", "Absent"]}>
          {staff.map((s) => {
            const m = summariseStaff(monthByStaff.get(s.id) ?? []);
            return (
              <tr key={s.id}>
                <td>{s.nameWithInitials ?? s.fullName}</td>
                <td>{m.marked}</td>
                <td>{m.present}</td>
                <td>{m.late ? <Pill tone="amber">{m.late}</Pill> : 0}</td>
                <td>{m.onLeave}</td>
                <td>{m.absent ? <Pill tone="red">{m.absent}</Pill> : 0}</td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </div>
  );
}
