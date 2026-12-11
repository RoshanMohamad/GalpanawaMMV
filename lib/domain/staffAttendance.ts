/** Staff arrival / departure log rules (R-14). Pure functions. */

export type StaffStatus = "PRESENT" | "LATE" | "ON_LEAVE" | "ABSENT";

/** "07:18" → minutes since midnight, or null when it is not a valid 24-hour time. */
export function parseTime(s: string): number | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(s.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function normaliseTime(s: string): string | null {
  const mins = parseTime(s);
  return mins === null ? null : `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

/** Returns an error message, or null when the entry is consistent. */
export function validateStaffDay(e: { status: StaffStatus; arrival?: string | null; departure?: string | null }): string | null {
  const a = e.arrival ? parseTime(e.arrival) : null;
  const d = e.departure ? parseTime(e.departure) : null;
  if (e.arrival && a === null) return "Arrival time must be like 07:30";
  if (e.departure && d === null) return "Departure time must be like 14:30";
  if (a !== null && d !== null && d <= a) return "Departure must be after arrival";
  if ((e.status === "ABSENT" || e.status === "ON_LEAVE") && (a !== null || d !== null)) return "Absent or on-leave staff cannot have arrival or departure times";
  return null;
}

export type StaffSummary = { present: number; late: number; onLeave: number; absent: number; marked: number };

export function summariseStaff(days: readonly StaffStatus[]): StaffSummary {
  const s: StaffSummary = { present: 0, late: 0, onLeave: 0, absent: 0, marked: days.length };
  for (const d of days) {
    if (d === "PRESENT") s.present++;
    else if (d === "LATE") s.late++;
    else if (d === "ON_LEAVE") s.onLeave++;
    else s.absent++;
  }
  return s;
}

/** Minutes late against the official start time (0 when on time or no arrival). */
export function minutesLate(arrival: string | null, start = "07:30"): number {
  const a = arrival ? parseTime(arrival) : null;
  const s = parseTime(start);
  return a !== null && s !== null && a > s ? a - s : 0;
}
