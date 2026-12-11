/** Date helpers. Display format is DD/MM/YYYY (Sri Lankan convention); timezone Asia/Colombo. */

export const SCHOOL_TZ = "Asia/Colombo";

/** "04/12/2026" */
export function formatDate(d: Date | null | undefined): string {
  if (!d) return "—";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: SCHOOL_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")}`;
}

/** "04/12/2026 9:44 AM" */
export function formatDateTime(d: Date | null | undefined): string {
  if (!d) return "—";
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: SCHOOL_TZ,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(d);
  return `${formatDate(d)} ${time}`;
}

/** "Friday, 4 December 2026" */
export function formatLongDate(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: SCHOOL_TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** Parse "DD/MM/YYYY" into a UTC date-only value. Returns null for impossible dates (31/02/2008). */
export function parseDisplayDate(s: string): Date | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d;
}

/** Morning / afternoon / evening greeting in school time. */
export function greeting(now: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: SCHOOL_TZ, hour: "numeric", hour12: false }).format(now),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
