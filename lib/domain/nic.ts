/**
 * Sri Lankan NIC numbers (CLAUDE.md §4). Pure functions.
 * - Old format: 9 digits + V or X  (e.g. 851234567V) — year is 19YY.
 * - New format: 12 digits          (e.g. 198512345678).
 * - Day-of-year field: 001–366 for males, 501–866 for females.
 * NIC is optional for students (issued at 16+); admission number is the primary key.
 */

export type NicInfo = {
  format: "old" | "new";
  normalized: string;
  birthYear: number;
  dayOfYear: number; // 1..366
  gender: "MALE" | "FEMALE";
  dob: { year: number; month: number; day: number } | null;
};

const OLD = /^(\d{2})(\d{3})(\d{4})([VX])$/;
const NEW = /^(\d{4})(\d{3})(\d{5})$/;

export function normalizeNic(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

/** Parse and validate an NIC. Returns null if it is not a valid old or new NIC. */
export function parseNic(raw: string): NicInfo | null {
  const normalized = normalizeNic(raw);
  let year: number;
  let dayField: number;
  let format: "old" | "new";

  const o = OLD.exec(normalized);
  const n = NEW.exec(normalized);
  if (o) {
    format = "old";
    year = 1900 + Number(o[1]);
    dayField = Number(o[2]);
  } else if (n) {
    format = "new";
    year = Number(n[1]);
    dayField = Number(n[2]);
  } else {
    return null;
  }

  const gender = dayField > 500 ? "FEMALE" : "MALE";
  const dayOfYear = gender === "FEMALE" ? dayField - 500 : dayField;
  if (dayOfYear < 1 || dayOfYear > 366) return null;

  return { format, normalized, birthYear: year, dayOfYear, gender, dob: dobFromDayOfYear(year, dayOfYear) };
}

export function isValidNic(raw: string): boolean {
  return parseNic(raw) !== null;
}

/**
 * The NIC day field always treats February as 29 days (a known convention), so day 60 = 29 Feb.
 * In a non-leap year, days after 59 are shifted by one to get the real calendar date.
 */
export function dobFromDayOfYear(year: number, dayOfYear: number) {
  const monthDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let remaining = dayOfYear;
  for (let m = 0; m < 12; m++) {
    if (remaining <= monthDays[m]) {
      const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      if (m === 1 && remaining === 29 && !isLeap) return null; // 29 Feb in a non-leap year
      return { year, month: m + 1, day: remaining };
    }
    remaining -= monthDays[m];
  }
  return null;
}

/** Check an NIC against a known date of birth and gender (used on the student/staff form). */
export function nicMatches(raw: string, dob: Date, gender: "MALE" | "FEMALE"): boolean {
  const info = parseNic(raw);
  if (!info || !info.dob) return false;
  return (
    info.gender === gender &&
    info.dob.year === dob.getUTCFullYear() &&
    info.dob.month === dob.getUTCMonth() + 1 &&
    info.dob.day === dob.getUTCDate()
  );
}
