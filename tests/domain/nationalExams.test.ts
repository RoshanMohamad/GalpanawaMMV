import { describe, expect, it } from "vitest";
import { eligibilitySummary, qualifiesForAL, ruleForYear, scholarshipOutcome, subjectStats, summariseScholarship } from "@/lib/domain/nationalExams";
import { findDuplicateIndexes, parseALRow, parseOLRow, parseScholarshipRow, parseSubjectLines } from "@/lib/domain/nationalRows";

const rule = { minPasses: 6, minCredits: 3, requireFirstLanguage: true, requireMathematics: true };
const g = (...pairs: [string, string][]) => pairs.map(([subject, grade]) => ({ subject, grade }));

describe("qualifiesForAL", () => {
  const base = g(["Tamil", "C"], ["Mathematics", "S"], ["English", "S"], ["Science", "B"], ["History", "A"], ["Islam", "S"], ["ICT", "W"]);
  it("passes with 6 passes incl. first language + maths and 3 credits", () => expect(qualifiesForAL(base, rule)).toMatchObject({ qualified: true, passes: 6, credits: 3 }));
  it("fails when maths is W", () => {
    const r = qualifiesForAL(g(["Tamil", "C"], ["Mathematics", "W"], ["English", "S"], ["Science", "B"], ["History", "A"], ["Islam", "S"], ["ICT", "S"]), rule);
    expect(r.qualified).toBe(false);
    expect(r.reasons).toContain("no pass in Mathematics");
  });
  it("fails with too few credits and says why", () => {
    const r = qualifiesForAL(g(["Tamil", "S"], ["Maths", "S"], ["English", "S"], ["Science", "S"], ["History", "S"], ["Islam", "C"]), rule);
    expect(r.qualified).toBe(false);
    expect(r.reasons[0]).toMatch(/1 credit passes, needs 3/);
  });
  it("recognises Sinhala language and is case-insensitive", () => expect(qualifiesForAL(g(["SINHALA LANGUAGE", "A"], ["mathematics", "A"], ["a", "A"], ["b", "A"], ["c", "S"], ["d", "S"]), rule).qualified).toBe(true));
  it("a relaxed rule can drop the subject requirements", () => expect(qualifiesForAL(g(["x", "C"], ["y", "C"], ["z", "C"]), { minPasses: 3, minCredits: 3, requireFirstLanguage: false, requireMathematics: false }).qualified).toBe(true));
});

describe("scholarship", () => {
  it("the cut-off mark itself passes", () => {
    expect(scholarshipOutcome(150, 150)).toBe("PASS");
    expect(scholarshipOutcome(149, 150)).toBe("BELOW");
    expect(scholarshipOutcome(180, null)).toBe("NO_CUTOFF");
  });
  it("summary excludes rows without a cut-off from the pass %", () => {
    const s = summariseScholarship([{ total: 160, cutoff: 150 }, { total: 100, cutoff: 150 }, { total: 190, cutoff: null }]);
    expect(s).toMatchObject({ candidates: 3, judged: 2, passed: 1, passPercent: 50, highest: 190, noCutoff: 1 });
    expect(s.average).toBe(150);
  });
});

describe("subjectStats / ruleForYear / eligibility", () => {
  it("merges subject names and counts grades", () => {
    const s = subjectStats([g(["Tamil", "A"], ["Maths", "W"]), g(["tamil", "S"], ["Maths", "C"])], ["A", "B", "C", "S", "W"]);
    expect(s.find((x) => x.subject === "Tamil")).toMatchObject({ sat: 2, passed: 2, passPercent: 100 });
    expect(s.find((x) => x.subject === "Maths")).toMatchObject({ sat: 2, passed: 1, passPercent: 50 });
  });
  it("uses the latest rule that has started", () => {
    const rules = [{ effectiveFromYear: 2010, v: 1 }, { effectiveFromYear: 2020, v: 2 }];
    expect(ruleForYear(rules, 2019)?.v).toBe(1);
    expect(ruleForYear(rules, 2024)?.v).toBe(2);
    expect(ruleForYear(rules, 2005)).toBeNull();
  });
  it("counts eligibility", () => expect(eligibilitySummary([{ universityEligible: true }, { universityEligible: false }, { universityEligible: null }, { universityEligible: true }])).toEqual({ eligible: 2, notEligible: 1, unknown: 1, percent: 66.7 }));
});

describe("row parsers", () => {
  it("scholarship: valid and invalid", () => {
    expect(parseScholarshipRow({ admissionNo: "A1", year: 2024, indexNo: "123456", totalMarks: 155, district: "Kandy", medium: "Tamil" }).ok).toBe(true);
    const bad = parseScholarshipRow({ admissionNo: "", year: 2001, indexNo: "1", totalMarks: 250, district: "", medium: "x" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.length).toBeGreaterThanOrEqual(5);
  });
  it("O/L: subjects, blank = not sat, bad grade reported", () => {
    const ok = parseOLRow({ admissionNo: "A1", year: 2024, indexNo: "3001" }, { Tamil: "a", Maths: "", English: "S" });
    expect(ok.ok && ok.value.grades).toEqual([{ subject: "Tamil", grade: "A" }, { subject: "English", grade: "S" }]);
    const bad = parseOLRow({ admissionNo: "A1", year: 2024, indexNo: "3001" }, { Tamil: "F" });
    expect(bad.ok).toBe(false);
  });
  it("A/L: F is valid, W is not; z-score and ranks checked", () => {
    expect(parseALRow({ admissionNo: "A1", year: 2024, indexNo: "9001", stream: "Commerce", zScore: "1.2345", districtRank: 12, islandRank: "800", universityEligible: "Yes" }, { Economics: "F" }).ok).toBe(true);
    expect(parseALRow({ admissionNo: "A1", year: 2024, indexNo: "9001", stream: "Commerce" }, { Economics: "W" }).ok).toBe(false);
    const bad = parseALRow({ admissionNo: "A1", year: 2024, indexNo: "9001", stream: "Arts", zScore: 9, districtRank: 0, universityEligible: "maybe" }, { History: "A" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors).toHaveLength(3);
  });
  it("parses manual subject lines", () => expect(parseSubjectLines("Mathematics A\nTamil: B; Science = c")).toEqual({ Mathematics: "A", Tamil: "B", Science: "c" }));
  it("finds duplicate index numbers in one file", () => expect([...findDuplicateIndexes([{ rowNumber: 2, year: 2024, indexNo: "X1" }, { rowNumber: 3, year: 2024, indexNo: "x1" }, { rowNumber: 4, year: 2023, indexNo: "X1" }]).keys()]).toEqual([3]));
});
