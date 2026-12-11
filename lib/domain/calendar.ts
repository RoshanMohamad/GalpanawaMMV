/**
 * School calendar maths (R-12–R-15). Pure functions on ISO dates ("YYYY-MM-DD") so there is no
 * time-zone drift: attendance and leave are whole dates (CLAUDE.md §12).
 * A day is a school day when it is Monday–Friday, unless the SchoolDay table says otherwise
 * (Poya days and holidays are marked closed; a Saturday event can be marked open).
 */
import { SCHOOL_TZ } from "./dates";

export type Iso = string;
export type Overrides = ReadonlyMap<Iso, boolean>;

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseIso(s: string): Date | null {
  const m = ISO.exec(s);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.toISOString().slice(0, 10) === s ? d : null;
}

export const toIso = (d: Date): Iso => d.toISOString().slice(0, 10);

/** Today's date in Sri Lanka, whatever the server's clock zone is. */
export function todayIso(now: Date = new Date()): Iso {
  return new Intl.DateTimeFormat("en-CA", { timeZone: SCHOOL_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(iso: Iso, n: number): Iso {
  const d = parseIso(iso);
  if (!d) throw new RangeError(`Bad date ${iso}`);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(iso: Iso): number {
  const d = parseIso(iso);
  if (!d) throw new RangeError(`Bad date ${iso}`);
  return d.getUTCDay();
}

export function eachDay(from: Iso, to: Iso): Iso[] {
  const out: Iso[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function isSchoolDay(iso: Iso, overrides: Overrides): boolean {
  const o = overrides.get(iso);
  if (o !== undefined) return o;
  const w = weekday(iso);
  return w >= 1 && w <= 5;
}

export function schoolDaysBetween(from: Iso, to: Iso, overrides: Overrides): Iso[] {
  return from > to ? [] : eachDay(from, to).filter((d) => isSchoolDay(d, overrides));
}

/** "2026-03" → first and last day of that month. */
export function monthRange(ym: string): { from: Iso; to: Iso } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return null;
  const from = `${m[1]}-${m[2]}-01`;
  if (!parseIso(from)) return null;
  const next = new Date(Date.UTC(+m[1], +m[2], 1));
  next.setUTCDate(0);
  return { from, to: toIso(next) };
}

/** Days of leave taken: school days in the range; a single half-day request counts 0.5. */
export function leaveDays(from: Iso, to: Iso, halfDay: boolean, overrides: Overrides): number {
  const days = schoolDaysBetween(from, to, overrides).length;
  return halfDay && from === to && days === 1 ? 0.5 : days;
}

export function rangesOverlap(aFrom: Iso, aTo: Iso, bFrom: Iso, bTo: Iso): boolean {
  return aFrom <= bTo && bFrom <= aTo;
}

/** Part of [from, to] that falls inside [lo, hi], or null. */
export function clampRange(from: Iso, to: Iso, lo: Iso, hi: Iso): { from: Iso; to: Iso } | null {
  const f = from > lo ? from : lo;
  const t = to < hi ? to : hi;
  return f <= t ? { from: f, to: t } : null;
}
