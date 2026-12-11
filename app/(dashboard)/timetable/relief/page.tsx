import type { Metadata } from "next";
import { ActionForm } from "@/components/forms/ActionForm";
import { Alert, Card, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { parseIso, todayIso, weekday } from "@/lib/domain/calendar";
import { formatDate } from "@/lib/domain/dates";
import { DAY_NAMES, freeTeachers, timetableDay } from "@/lib/domain/timetable";
import { resolveYear, staffName, teachingStaff } from "@/lib/timetable/queries";
import { assignRelief, removeRelief } from "../actions";

export const metadata: Metadata = { title: "Daily relief" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** R-11: who is away today, which lessons are uncovered, and who is free to cover each period. */
export default async function ReliefPage({ searchParams }: PageProps<"/timetable/relief">) {
  const user = await requireCapability("timetable.view");
  const sp = await searchParams;
  const date = parseIso(str(sp.date)) ? str(sp.date) : todayIso();
  const when = parseIso(date)!;
  const day = timetableDay(weekday(date));
  const edit = can(user.role, "timetable.edit");
  const year = await resolveYear(date.slice(0, 4));

  const picker = (
    <Card>
      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs font-medium">
          Date
          <input type="date" name="date" defaultValue={date} className={inputClass} />
        </label>
        <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
      </form>
    </Card>
  );
  if (!day) return (<div className="flex flex-col gap-5">{picker}<Alert tone="amber">{formatDate(when)} is a weekend. Relief is only needed on school days.</Alert></div>);
  if (!year) return (<div className="flex flex-col gap-5">{picker}<Alert tone="amber">No academic year for {date.slice(0, 4)}.</Alert></div>);

  const [staff, slots, leaves, attendance, reliefs] = await Promise.all([
    teachingStaff(),
    db.timetableSlot.findMany({ where: { academicYearId: year.id }, include: { subject: true, class: { include: { grade: true } } } }),
    db.leave.findMany({ where: { approvedAt: { not: null }, rejectedAt: null, fromDate: { lte: when }, toDate: { gte: when } } }),
    db.staffAttendance.findMany({ where: { date: when, status: { in: ["ABSENT", "ON_LEAVE"] } } }),
    db.reliefDuty.findMany({ where: { date: when }, include: { reliefStaff: true } }),
  ]);
  const away = new Set([...leaves.filter((l) => !l.halfDay).map((l) => l.staffId), ...attendance.map((a) => a.staffId)]);
  const halfDay = new Set(leaves.filter((l) => l.halfDay).map((l) => l.staffId));
  const absentTeachers = staff.filter((s) => away.has(s.id) || halfDay.has(s.id));
  const periods = Math.max(8, ...slots.map((s) => s.period));
  const reliefAt = (period: number, classId: string) => reliefs.find((r) => r.period === period && r.classId === classId);

  return (
    <div className="flex flex-col gap-5">
      {picker}
      <Card title={`Relief for ${DAY_NAMES[day]} ${formatDate(when)}`} subtitle="Teachers on approved leave or marked absent. Half-day leave is shown too; cover the periods that apply.">
        {absentTeachers.length === 0 ? (
          <p className="text-sm text-muted">No teaching staff are away on this date.</p>
        ) : (
          <div className="flex flex-col gap-6">
            {absentTeachers.map((t) => {
              const lessons = slots.filter((s) => s.staffId === t.id && s.day === day).sort((a, b) => a.period - b.period);
              return (
                <div key={t.id}>
                  <h3 className="mb-2 text-sm font-semibold">
                    {staffName(t)} {halfDay.has(t.id) && !away.has(t.id) && <Pill tone="amber">Half day</Pill>}
                  </h3>
                  {lessons.length === 0 ? (
                    <p className="text-sm text-muted">No lessons today.</p>
                  ) : (
                    <Table head={["Period", "Class", "Subject", "Relief teacher"]}>
                      {lessons.map((l) => {
                        const r = reliefAt(l.period, l.classId);
                        const busy = new Set([...away, ...reliefs.filter((x) => x.period === l.period).map((x) => x.reliefStaffId)]);
                        const free = freeTeachers(staff, slots, day, l.period, busy);
                        return (
                          <tr key={l.id}>
                            <td className="font-semibold">{l.period}</td>
                            <td>
                              {l.class.grade.level}-{l.class.name}
                            </td>
                            <td>{l.subject.name}</td>
                            <td>
                              {r && (
                                <div className="flex items-center gap-2">
                                  <Pill tone="green">{staffName(r.reliefStaff)}</Pill>
                                  {edit && (
                                    <ActionForm action={removeRelief} submitLabel="Remove" variant="secondary">
                                      <input type="hidden" name="id" value={r.id} />
                                    </ActionForm>
                                  )}
                                </div>
                              )}
                              {!r && edit && (
                                <ActionForm action={assignRelief} submitLabel="Assign">
                                  <input type="hidden" name="date" value={date} />
                                  <input type="hidden" name="period" value={l.period} />
                                  <input type="hidden" name="classId" value={l.classId} />
                                  <input type="hidden" name="absentStaffId" value={t.id} />
                                  <select name="reliefStaffId" required className={inputClass}>
                                    <option value="">Free teachers ({free.length})…</option>
                                    {free.map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {staffName(f)}
                                      </option>
                                    ))}
                                  </select>
                                </ActionForm>
                              )}
                              {!r && !edit && <Pill tone="amber">Not covered</Pill>}
                            </td>
                          </tr>
                        );
                      })}
                    </Table>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card title="Free teachers by period" subtitle="Not teaching, not away and not already covering another class">
        <Table head={["Period", "Free teachers"]}>
          {Array.from({ length: periods }, (_, i) => {
            const busy = new Set([...away, ...reliefs.filter((x) => x.period === i + 1).map((x) => x.reliefStaffId)]);
            const free = freeTeachers(staff, slots, day, i + 1, busy);
            return (
              <tr key={i}>
                <td className="font-semibold">{i + 1}</td>
                <td className="text-sm">{free.length ? free.map(staffName).join(", ") : <span className="text-muted">None</span>}</td>
              </tr>
            );
          })}
        </Table>
      </Card>
    </div>
  );
}
