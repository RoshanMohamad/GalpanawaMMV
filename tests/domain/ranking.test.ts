import { describe, expect, it } from "vitest";
import { ordinal, rankByTotal, subjectAverage, summarise } from "@/lib/domain/ranking";

const s = (studentId: string, ...marks: (number | null)[]) => ({
  studentId,
  marks: marks.map((mark, i) => ({ subjectId: `sub${i}`, mark })),
});

describe("rankByTotal", () => {
  it("uses standard competition ranking: ties share a rank and the next rank skips (1, 2, 2, 4)", () => {
    const ranked = rankByTotal([s("a", 90, 90), s("b", 80, 85), s("c", 85, 80), s("d", 50, 50)]);
    expect(ranked.map((r) => [r.studentId, r.rank])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 2],
      ["d", 4],
    ]);
  });

  it("handles everyone tied", () => {
    const ranked = rankByTotal([s("a", 50), s("b", 50), s("c", 50)]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 1, 1]);
  });

  it("handles an empty class", () => {
    expect(rankByTotal([])).toEqual([]);
  });
});

describe("summarise", () => {
  it("averages over subjects actually sat and flags AB (H. Nusra sample: 537 over 7)", () => {
    const r = summarise(s("nusra", 74, null, 76, 72, 77, 86, 78, 74));
    expect(r.total).toBe(537);
    expect(r.sat).toBe(7);
    expect(r.average).toBe(76.7);
    expect(r.hasAbsent).toBe(true);
    expect(r.absentCount).toBe(1);
  });

  it("treats 0 as a real mark, not absent", () => {
    const r = summarise(s("x", 0, 50));
    expect(r.sat).toBe(2);
    expect(r.average).toBe(25);
    expect(r.hasAbsent).toBe(false);
  });

  it("returns a null average when every subject is AB", () => {
    expect(summarise(s("x", null, null)).average).toBeNull();
  });
});

describe("subjectAverage", () => {
  it("is the mean of non-absent marks", () => {
    expect(subjectAverage([60, null, 70])).toBe(65);
    expect(subjectAverage([null])).toBeNull();
  });
});

describe("ordinal", () => {
  it.each([
    [1, "1st"],
    [2, "2nd"],
    [3, "3rd"],
    [4, "4th"],
    [11, "11th"],
    [12, "12th"],
    [13, "13th"],
    [21, "21st"],
    [102, "102nd"],
  ])("%i → %s", (n, s2) => expect(ordinal(n)).toBe(s2));
});
