import { describe, expect, it } from "vitest";
import { findClash, freeTeachers, periodsFor, teacherLoad, timetableDay } from "@/lib/domain/timetable";

const s = (classId: string, day: number, period: number, staffId: string, room?: string) => ({ classId, day, period, subjectId: "math", staffId, room });

describe("periodsFor", () => {
  const rules = [
    { effectiveFromYear: 2010, gradeFrom: 1, gradeTo: 13, daysPerWeek: 5, periodsPerDay: 8 },
    { effectiveFromYear: 2024, gradeFrom: 1, gradeTo: 5, daysPerWeek: 5, periodsPerDay: 7 },
  ];
  it("uses the latest rule that covers the grade", () => {
    expect(periodsFor(rules, 2025, 3)).toEqual({ days: 5, periods: 7, total: 35 });
    expect(periodsFor(rules, 2025, 9).total).toBe(40);
    expect(periodsFor(rules, 2020, 3).total).toBe(40);
  });
  it("defaults to 5 x 8 with no rules", () => expect(periodsFor([], 2026, 1).total).toBe(40));
});

describe("findClash", () => {
  const existing = [s("A", 1, 1, "t1", "R1"), s("B", 2, 3, "t2")];
  it("flags a teacher in two classes at the same time", () => expect(findClash(existing, s("C", 1, 1, "t1"))?.kind).toBe("teacher"));
  it("flags a room used twice (case-insensitive)", () => expect(findClash(existing, s("C", 1, 1, "t9", " r1 "))?.kind).toBe("room"));
  it("ignores blank rooms", () => expect(findClash(existing, s("C", 1, 1, "t9"))).toBeNull());
  it("allows replacing the slot in the same class cell", () => expect(findClash(existing, s("A", 1, 1, "t1", "R1"))).toBeNull());
  it("allows the same teacher in a different period", () => expect(findClash(existing, s("C", 1, 2, "t1"))).toBeNull());
});

describe("teacherLoad", () => {
  it("free = total slots - assigned (28 of 40 leaves 12)", () => expect(teacherLoad(28, 20, 40)).toEqual({ assigned: 28, scheduled: 20, toSchedule: 8, free: 12, overloaded: false }));
  it("flags overload", () => expect(teacherLoad(45, 45, 40)).toMatchObject({ free: 0, overloaded: true }));
});

describe("freeTeachers / timetableDay", () => {
  const t = [{ id: "t1" }, { id: "t2" }, { id: "t3" }];
  it("removes teachers who teach or are busy", () => expect(freeTeachers(t, [s("A", 1, 1, "t1")], 1, 1, new Set(["t2"]))).toEqual([{ id: "t3" }]));
  it("maps weekdays", () => {
    expect(timetableDay(1)).toBe(1);
    expect(timetableDay(5)).toBe(5);
    expect(timetableDay(0)).toBeNull();
    expect(timetableDay(6)).toBeNull();
  });
});
