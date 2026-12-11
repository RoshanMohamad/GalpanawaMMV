import { describe, expect, it } from "vitest";
import { planStep } from "@/lib/domain/promotion";

describe("planStep", () => {
  it("promotes to the next grade", () => {
    expect(planStep(10, "PROMOTE")).toEqual({ outcome: "PROMOTED", nextGrade: 11 });
  });
  it("repeats in the same grade", () => {
    expect(planStep(7, "REPEAT")).toEqual({ outcome: "REPEATED", nextGrade: 7 });
  });
  it("a student who left has no next enrolment", () => {
    expect(planStep(7, "LEFT")).toEqual({ outcome: "LEFT", nextGrade: null });
  });
  it("completes schooling after Grade 13", () => {
    expect(planStep(13, "PROMOTE")).toEqual({ outcome: "COMPLETED", nextGrade: null });
    expect(planStep(13, "REPEAT").nextGrade).toBe(13);
  });
  it("rejects invalid grades", () => {
    expect(() => planStep(0, "PROMOTE")).toThrow(RangeError);
    expect(() => planStep(14, "PROMOTE")).toThrow(RangeError);
  });
});
