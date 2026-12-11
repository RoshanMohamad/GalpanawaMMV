import { describe, expect, it } from "vitest";
import { marksFromExceptions, summariseAttendance, type DayMark } from "@/lib/domain/attendance";

const days = (present: number, absent: number, late: number): DayMark[] => [
  ...Array<DayMark>(present).fill("PRESENT"),
  ...Array<DayMark>(absent).fill("ABSENT"),
  ...Array<DayMark>(late).fill("LATE"),
];

describe("summariseAttendance", () => {
  it("counts late as present by default (A. R. Rizna sample: 190 days, 5 absent, 2 late → 97.4%)", () => {
    const r = summariseAttendance(days(183, 5, 2));
    expect(r).toEqual({ schoolDays: 190, present: 185, absent: 5, late: 2, percent: 97.4 });
  });

  it("can treat late as not present when the school decides so", () => {
    const r = summariseAttendance(days(183, 5, 2), { lateCountsAsPresent: false });
    expect(r.present).toBe(183);
    expect(r.percent).toBe(96.3);
  });

  it("returns null % when there were no school days", () => {
    expect(summariseAttendance([]).percent).toBeNull();
  });
});

describe("marksFromExceptions", () => {
  it("treats a missing row on a submitted day as present, and skips days not yet marked", () => {
    const { marks, notMarked } = marksFromExceptions(
      ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"],
      new Set(["2026-12-01", "2026-12-02", "2026-12-03"]),
      new Map([["2026-12-02", "ABSENT" as const]]),
    );
    expect(marks).toEqual(["PRESENT", "ABSENT", "PRESENT"]);
    expect(notMarked).toEqual(["2026-12-04"]);
  });
});
