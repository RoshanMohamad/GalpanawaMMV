import { describe, expect, it } from "vitest";
import { DEFAULT_GRADE_SCALE, gradeDistribution, gradeFor, scaleForYear, validateScale } from "@/lib/domain/grading";

describe("gradeFor", () => {
  it("applies the default bands at each boundary", () => {
    expect(gradeFor(100)).toBe("A");
    expect(gradeFor(75)).toBe("A");
    expect(gradeFor(74.5)).toBe("B");
    expect(gradeFor(65)).toBe("B");
    expect(gradeFor(64)).toBe("C");
    expect(gradeFor(50)).toBe("C");
    expect(gradeFor(49)).toBe("S");
    expect(gradeFor(35)).toBe("S");
    expect(gradeFor(34)).toBe("W");
    expect(gradeFor(0)).toBe("W");
  });

  it("returns null for an absent (AB) subject, which is different from 0", () => {
    expect(gradeFor(null)).toBeNull();
    expect(gradeFor(0)).toBe("W");
  });

  it("rejects marks outside 0–100", () => {
    expect(() => gradeFor(101)).toThrow(RangeError);
    expect(() => gradeFor(-1)).toThrow(RangeError);
  });

  it("uses a custom scale", () => {
    const scale = [
      { grade: "A", minMark: 80 },
      { grade: "W", minMark: 0 },
    ];
    expect(gradeFor(79, scale)).toBe("W");
    expect(gradeFor(80, scale)).toBe("A");
  });
});

describe("validateScale", () => {
  it("accepts the default scale", () => {
    expect(() => validateScale(DEFAULT_GRADE_SCALE)).not.toThrow();
  });
  it("rejects a scale with no 0 floor", () => {
    expect(() => validateScale([{ grade: "A", minMark: 75 }])).toThrow(/start at 0/);
  });
  it("rejects duplicate grades and equal minimums", () => {
    expect(() =>
      validateScale([
        { grade: "A", minMark: 75 },
        { grade: "A", minMark: 0 },
      ]),
    ).toThrow(/twice/);
    expect(() =>
      validateScale([
        { grade: "A", minMark: 50 },
        { grade: "B", minMark: 50 },
        { grade: "W", minMark: 0 },
      ]),
    ).toThrow(/same minimum/);
  });
});

describe("scaleForYear", () => {
  const rows = [
    { effectiveFromYear: 2010, grade: "A", minMark: 75 },
    { effectiveFromYear: 2010, grade: "W", minMark: 0 },
    { effectiveFromYear: 2027, grade: "A", minMark: 80 },
    { effectiveFromYear: 2027, grade: "W", minMark: 0 },
  ];
  it("keeps the scale that was in force for historical years", () => {
    expect(scaleForYear(rows, 2018)[0]).toEqual({ grade: "A", minMark: 75 });
    expect(scaleForYear(rows, 2027)[0]).toEqual({ grade: "A", minMark: 80 });
  });
  it("falls back to the default before any stored scale", () => {
    expect(scaleForYear(rows, 2005)).toEqual(DEFAULT_GRADE_SCALE);
  });
});

describe("gradeDistribution", () => {
  it("counts grades, excludes absentees, and computes pass rate (W fails)", () => {
    // 11-A Maths, Term 3 sample: 3 A, 3 B, 2 C, 2 S, 1 W, 1 AB
    const marks = [91, 72, 77, 84, 66, 62, null, 71, 58, 44, 38, 29];
    const d = gradeDistribution(marks);
    expect(d.sat).toBe(11);
    expect(d.counts).toEqual({ A: 3, B: 3, C: 2, S: 2, W: 1 });
    expect(d.passRate).toBe(90.9);
  });
});
