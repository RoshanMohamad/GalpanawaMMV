/**
 * National exam rules (R-21 to R-24). Pure functions.
 * ⚠ The O/L → A/L rule changes over time (settings, per year). "First language" and "Mathematics" are
 * recognised by subject name, because national results are stored with the subject names as printed.
 * Z-score, district rank and island rank are imported from official results and never calculated.
 */

export const OL_GRADES = ["A", "B", "C", "S", "W"] as const;
export const AL_GRADES = ["A", "B", "C", "S", "F"] as const;
export type ExamKind = "scholarship" | "ol" | "al";

export type SubjectGrade = { subject: string; grade: string };

const FAIL = new Set(["W", "F"]);
export const isPass = (grade: string) => !FAIL.has(grade.toUpperCase());
export const isCredit = (grade: string) => ["A", "B", "C"].includes(grade.toUpperCase());

/** Subject names compare without case or extra spaces. */
export const subjectKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export const isFirstLanguage = (s: string) => /^(tamil|sinhala)( language| lang\.?)?$/.test(subjectKey(s)) || subjectKey(s) === "first language";
export const isMathematics = (s: string) => /^(mathematics|maths?)$/.test(subjectKey(s));

export type QualificationRule = { minPasses: number; minCredits: number; requireFirstLanguage: boolean; requireMathematics: boolean };

export type Qualification = { qualified: boolean; passes: number; credits: number; reasons: string[] };

/** Does an O/L result qualify for A/L under the rule? Required subjects must be passes. */
export function qualifiesForAL(grades: readonly SubjectGrade[], rule: QualificationRule): Qualification {
  const passes = grades.filter((g) => isPass(g.grade));
  const credits = grades.filter((g) => isCredit(g.grade));
  const reasons: string[] = [];
  if (passes.length < rule.minPasses) reasons.push(`${passes.length} passes, needs ${rule.minPasses}`);
  if (credits.length < rule.minCredits) reasons.push(`${credits.length} credit passes, needs ${rule.minCredits}`);
  if (rule.requireFirstLanguage && !passes.some((g) => isFirstLanguage(g.subject))) reasons.push("no pass in the first language");
  if (rule.requireMathematics && !passes.some((g) => isMathematics(g.subject))) reasons.push("no pass in Mathematics");
  return { qualified: reasons.length === 0, passes: passes.length, credits: credits.length, reasons };
}

export type ScholarshipOutcome = "PASS" | "BELOW" | "NO_CUTOFF";

/** Pass when the total reaches the cut-off for that year, district and medium (the cut-off itself passes). */
export function scholarshipOutcome(total: number, cutoff: number | null | undefined): ScholarshipOutcome {
  if (cutoff == null) return "NO_CUTOFF";
  return total >= cutoff ? "PASS" : "BELOW";
}

export const percent = (n: number, d: number): number | null => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);

export type ScholarshipSummary = { candidates: number; judged: number; passed: number; passPercent: number | null; highest: number | null; average: number | null; noCutoff: number };

export function summariseScholarship(rows: readonly { total: number; cutoff: number | null }[]): ScholarshipSummary {
  const judged = rows.filter((r) => r.cutoff != null);
  const passed = judged.filter((r) => scholarshipOutcome(r.total, r.cutoff) === "PASS").length;
  const totals = rows.map((r) => r.total);
  return {
    candidates: rows.length,
    judged: judged.length,
    passed,
    passPercent: percent(passed, judged.length),
    highest: totals.length ? Math.max(...totals) : null,
    average: totals.length ? Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 10) / 10 : null,
    noCutoff: rows.length - judged.length,
  };
}

export type SubjectStat = { subject: string; sat: number; passed: number; passPercent: number | null; counts: Record<string, number> };

/** Subject-wise results across candidates (R-22 school pass rate by subject). Names are merged case-insensitively. */
export function subjectStats(results: readonly (readonly SubjectGrade[])[], grades: readonly string[]): SubjectStat[] {
  const map = new Map<string, SubjectStat>();
  for (const r of results) {
    for (const g of r) {
      const key = subjectKey(g.subject);
      let s = map.get(key);
      if (!s) map.set(key, (s = { subject: g.subject.trim(), sat: 0, passed: 0, passPercent: null, counts: Object.fromEntries(grades.map((x) => [x, 0])) }));
      const grade = g.grade.toUpperCase();
      s.sat++;
      if (isPass(grade)) s.passed++;
      s.counts[grade] = (s.counts[grade] ?? 0) + 1;
    }
  }
  return [...map.values()].map((s) => ({ ...s, passPercent: percent(s.passed, s.sat) })).sort((a, b) => a.subject.localeCompare(b.subject));
}

/** The rule in force for an exam year: the latest one that started on or before it. */
export function ruleForYear<T extends { effectiveFromYear: number }>(rules: readonly T[], year: number): T | null {
  return [...rules].filter((r) => r.effectiveFromYear <= year).sort((a, b) => b.effectiveFromYear - a.effectiveFromYear)[0] ?? null;
}

/** Counts of A/L students per university eligibility: true, false, or not recorded. */
export function eligibilitySummary(rows: readonly { universityEligible: boolean | null }[]) {
  const eligible = rows.filter((r) => r.universityEligible === true).length;
  const notEligible = rows.filter((r) => r.universityEligible === false).length;
  return { eligible, notEligible, unknown: rows.length - eligible - notEligible, percent: percent(eligible, eligible + notEligible) };
}
