import { describe, expect, it } from "vitest";
import { buildProgress, buildSheet, latestTerm, needsSupport, parseMarkInput, topAchievers, type SheetStudent } from "@/lib/domain/termSheet";

const S = ["math", "sci", "eng"];
const stu = (id: string, marks: Record<string, number | "AB" | undefined>): SheetStudent => ({
  id,
  subjectIds: S,
  cells: Object.fromEntries(Object.entries(marks).flatMap(([k, v]) => (v === undefined ? [] : [[k, v === "AB" ? { mark: null, absent: true } : { mark: v, absent: false }]]))),
});

describe("parseMarkInput", () => {
  it("handles blank, AB, numbers and junk", () => {
    expect(parseMarkInput("  ")).toEqual({ kind: "blank" });
    expect(parseMarkInput("ab")).toEqual({ kind: "absent" });
    expect(parseMarkInput("A")).toEqual({ kind: "absent" });
    expect(parseMarkInput("0")).toEqual({ kind: "mark", mark: 0 });
    expect(parseMarkInput("87.5")).toEqual({ kind: "mark", mark: 87.5 });
    expect(parseMarkInput("100")).toEqual({ kind: "mark", mark: 100 });
    for (const bad of ["101", "-3", "8.55", "x", "12a"]) expect(parseMarkInput(bad).kind).toBe("invalid");
  });
});

describe("buildSheet", () => {
  const sheet = buildSheet(
    [
      stu("a", { math: 90, sci: 80, eng: 70 }), // 240
      stu("b", { math: 90, sci: 80, eng: 70 }), // 240 tie
      stu("c", { math: 60, sci: 30, eng: "AB" }), // 90, one AB, one W
      stu("d", {}), // nothing entered yet
    ],
    S,
  );
  it("ranks with ties sharing a rank and skipping the next", () => {
    expect(sheet.results.get("a")!.rank).toBe(1);
    expect(sheet.results.get("b")!.rank).toBe(1);
    expect(sheet.results.get("c")!.rank).toBe(3);
  });
  it("leaves students with no entries unranked and last", () => {
    expect(sheet.results.get("d")!.rank).toBeNull();
    expect(sheet.order).toEqual(["a", "b", "c", "d"]);
  });
  it("averages over subjects sat, flags AB, marks W", () => {
    const c = sheet.results.get("c")!;
    expect(c.average).toBe(45);
    expect(c.hasAbsent).toBe(true);
    expect(c.failedSubjects).toEqual(["sci"]);
    expect(c.complete).toBe(true); // AB counts as entered
    expect(sheet.results.get("d")!.complete).toBe(false);
    expect(sheet.incomplete).toBe(1);
  });
  it("class subject average ignores AB; distribution counts grades", () => {
    expect(sheet.subjects.eng.average).toBe(70);
    expect(sheet.subjects.eng.absent).toBe(1);
    expect(sheet.subjects.math.counts).toMatchObject({ A: 2, C: 1 });
    expect(sheet.subjects.math.passRate).toBe(100);
  });
  it("optional subjects: only the subjects a student sits are expected", () => {
    const r = buildSheet([{ id: "x", subjectIds: ["math"], cells: { math: { mark: 50, absent: false } } }], S);
    expect(r.results.get("x")!.complete).toBe(true);
    expect(r.subjects.sci.sat).toBe(0);
  });
});

describe("progress", () => {
  const t1 = buildSheet([stu("a", { math: 50, sci: 50, eng: 50 }), stu("b", { math: 80, sci: 80, eng: 80 })], S);
  const t2 = buildSheet([stu("a", { math: 90, sci: 90, eng: 90 }), stu("b", { math: 80, sci: 20, eng: 80 })], S);
  const p = buildProgress(["a", "b"], { 1: t1, 2: t2 });
  it("tracks rank and average change between the last two terms", () => {
    expect(p[0].rankChange).toBe(1); // 2nd → 1st
    expect(p[0].averageChange).toBe(40);
    expect(p[1].rankChange).toBe(-1);
    expect(p[0].terms[3]).toBeNull();
  });
  it("finds the latest term, top achievers and students needing support", () => {
    expect(latestTerm({ 1: t1, 2: t2 })).toBe(2);
    expect(topAchievers(t2, 1)).toEqual(["a"]);
    expect(needsSupport(t2)).toEqual(["b"]);
    expect(latestTerm({})).toBeNull();
  });
});
