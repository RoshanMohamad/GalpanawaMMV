import "server-only";
import { db } from "@/lib/db";
import { monthRange, toIso, type Iso } from "@/lib/domain/calendar";

export type PeriodChoice = { kind: "month" | "term" | "year"; value: string; label: string; from: Iso; to: Iso };

/** Turns "month:2026-03", "term:2" or "year" into a date range for a given school year. */
export async function resolvePeriod(year: number, raw: string): Promise<PeriodChoice> {
  const [kind, value = ""] = raw.split(":");
  if (kind === "month" && /^\d{4}-\d{2}$/.test(value)) {
    const r = monthRange(value);
    if (r) return { kind: "month", value, label: value, from: r.from, to: r.to };
  }
  if (kind === "term" && /^[123]$/.test(value)) {
    const t = await db.term.findFirst({ where: { number: Number(value), academicYear: { year } } });
    if (t?.startDate && t.endDate) return { kind: "term", value, label: `Term ${value} ${year}`, from: toIso(t.startDate), to: toIso(t.endDate) };
  }
  return { kind: "year", value: "", label: `Year ${year}`, from: `${year}-01-01`, to: `${year}-12-31` };
}
