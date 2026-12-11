/**
 * Timetable rules (R-06 to R-11). Pure functions.
 * ⚠ Open questions 5 and 6: periods per day by grade and the list of rooms. Defaults are 5 days x 8 periods.
 * Days are numbered 1 (Monday) to 5 (Friday).
 */

export const DAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export type SlotLike = { classId: string; day: number; period: number; subjectId: string; staffId: string; room?: string | null };

export type PeriodRule = { effectiveFromYear: number; gradeFrom: number; gradeTo: number; daysPerWeek: number; periodsPerDay: number };

/** Days and periods that apply to a grade in a year: the latest rule that has started and covers the grade. */
export function periodsFor(rules: readonly PeriodRule[], year: number, grade: number): { days: number; periods: number; total: number } {
  const hit = rules
    .filter((r) => r.effectiveFromYear <= year && grade >= r.gradeFrom && grade <= r.gradeTo)
    .sort((a, b) => b.effectiveFromYear - a.effectiveFromYear || b.gradeFrom - a.gradeFrom)[0];
  const days = hit?.daysPerWeek ?? 5;
  const periods = hit?.periodsPerDay ?? 8;
  return { days, periods, total: days * periods };
}

export type Clash = { kind: "class" | "teacher" | "room"; with: SlotLike };

/**
 * Would placing `cand` double-book something? The slot already at the same class/day/period is being
 * replaced, so it is ignored. Room clashes only apply when a room is given.
 */
export function findClash(existing: readonly SlotLike[], cand: SlotLike): Clash | null {
  const others = existing.filter((s) => !(s.classId === cand.classId && s.day === cand.day && s.period === cand.period));
  const same = others.filter((s) => s.day === cand.day && s.period === cand.period);
  const teacher = same.find((s) => s.staffId === cand.staffId);
  if (teacher) return { kind: "teacher", with: teacher };
  const room = cand.room?.trim().toLowerCase();
  if (room) {
    const r = same.find((s) => s.room?.trim().toLowerCase() === room);
    if (r) return { kind: "room", with: r };
  }
  return null;
}

/** Teacher load: periods taught per week and what is left. Free/relief periods = total slots - assigned (CLAUDE.md §4). */
export function teacherLoad(assignedPeriods: number, scheduledPeriods: number, totalSlots: number) {
  return {
    assigned: assignedPeriods,
    scheduled: scheduledPeriods,
    toSchedule: Math.max(assignedPeriods - scheduledPeriods, 0),
    free: Math.max(totalSlots - assignedPeriods, 0),
    overloaded: assignedPeriods > totalSlots,
  };
}

/** Teachers who can cover a period: not teaching then, not already on relief, not absent. */
export function freeTeachers<T extends { id: string }>(teachers: readonly T[], slots: readonly SlotLike[], day: number, period: number, busyIds: ReadonlySet<string> = new Set()): T[] {
  const teaching = new Set(slots.filter((s) => s.day === day && s.period === period).map((s) => s.staffId));
  return teachers.filter((t) => !teaching.has(t.id) && !busyIds.has(t.id));
}

/** Monday = 1 … Friday = 5 from a JS weekday (0 = Sunday); null for the weekend. */
export function timetableDay(jsWeekday: number): number | null {
  return jsWeekday >= 1 && jsWeekday <= 5 ? jsWeekday : null;
}

