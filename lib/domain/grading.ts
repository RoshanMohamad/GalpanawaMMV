/**
 * Term-exam grading (CLAUDE.md §4). Pure functions — no DB, no UI.
 * The scale is data (GradeScale rows, versioned by year), never hard-coded in callers.
 */

export type GradeBand = { grade: string; minMark: number };

/** Default scale: A ≥ 75, B ≥ 65, C ≥ 50, S ≥ 35, W < 35. ⚠ to be confirmed by the Principal. */
export const DEFAULT_GRADE_SCALE: readonly GradeBand[] = [
  { grade: "A", minMark: 75 },
  { grade: "B", minMark: 65 },
  { grade: "C", minMark: 50 },
  { grade: "S", minMark: 35 },
  { grade: "W", minMark: 0 },
];

/** Grades that count as a pass for school pass-rate figures (W is the fail grade). */
export const PASS_GRADES = new Set(["A", "B", "C", "S"]);

/** Throws if the scale is unusable: needs ≥1 band, a 0 floor, unique grades and strictly descending minimums. */
export function validateScale(scale: readonly GradeBand[]): void {
  if (scale.length === 0) throw new Error("Grade scale is empty");
  const sorted = [...scale].sort((a, b) => b.minMark - a.minMark);
  const grades = new Set<string>();
  let previous = Infinity;
  for (const band of sorted) {
    if (grades.has(band.grade)) throw new Error(`Grade ${band.grade} appears twice`);
    grades.add(band.grade);
    if (!Number.isInteger(band.minMark) || band.minMark < 0 || band.minMark > 100) {
      throw new Error(`Minimum mark for ${band.grade} must be a whole number from 0 to 100`);
    }
    if (band.minMark === previous) throw new Error("Two grades have the same minimum mark");
    previous = band.minMark;
  }
  if (sorted[sorted.length - 1].minMark !== 0) {
    throw new Error("The lowest grade must start at 0");
  }
}

/** Grade for a mark out of 100. Returns null for an absent ("AB") subject. */
export function gradeFor(mark: number | null, scale: readonly GradeBand[] = DEFAULT_GRADE_SCALE): string | null {
  if (mark === null) return null;
  if (!Number.isFinite(mark) || mark < 0 || mark > 100) {
    throw new RangeError(`Mark must be between 0 and 100, got ${mark}`);
  }
  const sorted = [...scale].sort((a, b) => b.minMark - a.minMark);
  for (const band of sorted) {
    if (mark >= band.minMark) return band.grade;
  }
  return sorted[sorted.length - 1].grade;
}

/** Pick the scale in force for a given academic year from all stored versions. */
export function scaleForYear(
  rows: readonly { effectiveFromYear: number; grade: string; minMark: number }[],
  year: number,
): GradeBand[] {
  const years = [...new Set(rows.map((r) => r.effectiveFromYear))].filter((y) => y <= year);
  if (years.length === 0) return [...DEFAULT_GRADE_SCALE];
  const inForce = Math.max(...years);
  return rows
    .filter((r) => r.effectiveFromYear === inForce)
    .map((r) => ({ grade: r.grade, minMark: r.minMark }))
    .sort((a, b) => b.minMark - a.minMark);
}

/** Count of each grade and its % for one subject (R-19). Absent marks are excluded. */
export function gradeDistribution(
  marks: readonly (number | null)[],
  scale: readonly GradeBand[] = DEFAULT_GRADE_SCALE,
): { counts: Record<string, number>; percents: Record<string, number>; sat: number; passRate: number } {
  const counts: Record<string, number> = Object.fromEntries(scale.map((b) => [b.grade, 0]));
  let sat = 0;
  let passed = 0;
  for (const mark of marks) {
    const g = gradeFor(mark, scale);
    if (g === null) continue;
    sat++;
    counts[g] = (counts[g] ?? 0) + 1;
    if (PASS_GRADES.has(g)) passed++;
  }
  const percents = Object.fromEntries(
    Object.entries(counts).map(([g, n]) => [g, sat ? round1((n / sat) * 100) : 0]),
  );
  return { counts, percents, sat, passRate: sat ? round1((passed / sat) * 100) : 0 };
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
