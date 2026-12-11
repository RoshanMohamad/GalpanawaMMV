/**
 * Attendance percentages (R-13). Pure functions.
 * Storage is exceptions-only: a missing row on a submitted school day means present.
 * ⚠ Open question 14: does LATE count as present? Default: yes. Configurable via `lateCountsAsPresent`.
 */

export type DayMark = "PRESENT" | "ABSENT" | "LATE";

export type AttendanceSummary = {
  schoolDays: number;
  present: number; // days counted as present under the policy
  absent: number;
  late: number;
  percent: number | null; // null when there were no school days
};

export function summariseAttendance(
  marks: readonly DayMark[],
  opts: { lateCountsAsPresent?: boolean } = {},
): AttendanceSummary {
  const lateCountsAsPresent = opts.lateCountsAsPresent ?? true;
  let absent = 0;
  let late = 0;
  for (const m of marks) {
    if (m === "ABSENT") absent++;
    else if (m === "LATE") late++;
  }
  const schoolDays = marks.length;
  const present = schoolDays - absent - (lateCountsAsPresent ? 0 : late);
  return {
    schoolDays,
    present,
    absent,
    late,
    percent: schoolDays ? Math.round((present / schoolDays) * 1000) / 10 : null,
  };
}

/**
 * Expand exceptions into a full list of day marks for the school days in a period.
 * Days without a submission are "not marked" and excluded, so they never count as present by accident.
 */
export function marksFromExceptions(
  schoolDays: readonly string[], // ISO dates (YYYY-MM-DD) that are school days
  submittedDays: ReadonlySet<string>,
  exceptions: ReadonlyMap<string, "ABSENT" | "LATE">,
): { marks: DayMark[]; notMarked: string[] } {
  const marks: DayMark[] = [];
  const notMarked: string[] = [];
  for (const day of schoolDays) {
    if (!submittedDays.has(day)) {
      notMarked.push(day);
      continue;
    }
    marks.push(exceptions.get(day) ?? "PRESENT");
  }
  return { marks, notMarked };
}
