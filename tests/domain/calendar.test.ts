import { describe, expect, it } from "vitest";
import { addDays, clampRange, eachDay, isSchoolDay, leaveDays, monthRange, parseIso, rangesOverlap, schoolDaysBetween, todayIso, weekday } from "@/lib/domain/calendar";
import { minutesLate, normaliseTime, parseTime, summariseStaff, validateStaffDay } from "@/lib/domain/staffAttendance";

const none = new Map<string, boolean>();

describe("calendar", () => {
  it("parses only real dates", () => {
    expect(parseIso("2026-02-29")).toBeNull();
    expect(parseIso("2024-02-29")).not.toBeNull();
    expect(parseIso("26-1-1")).toBeNull();
  });
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("weekday and default school days (Mon–Fri)", () => {
    expect(weekday("2026-12-11")).toBe(5); // Friday
    expect(isSchoolDay("2026-12-11", none)).toBe(true);
    expect(isSchoolDay("2026-12-12", none)).toBe(false);
    expect(isSchoolDay("2026-12-13", none)).toBe(false);
  });
  it("overrides win in both directions (Poya closed, Saturday event open)", () => {
    const o = new Map([["2026-12-11", false], ["2026-12-12", true]]);
    expect(isSchoolDay("2026-12-11", o)).toBe(false);
    expect(isSchoolDay("2026-12-12", o)).toBe(true);
  });
  it("school days in a range", () => {
    expect(schoolDaysBetween("2026-12-07", "2026-12-13", none)).toHaveLength(5);
    expect(schoolDaysBetween("2026-12-13", "2026-12-07", none)).toEqual([]);
    expect(eachDay("2026-12-30", "2027-01-02")).toHaveLength(4);
  });
  it("month ranges including leap February", () => {
    expect(monthRange("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(monthRange("2026-13")).toBeNull();
  });
  it("leave days skip weekends and holidays; half day is 0.5", () => {
    expect(leaveDays("2026-12-10", "2026-12-14", false, none)).toBe(3); // Thu Fri Mon
    expect(leaveDays("2026-12-10", "2026-12-14", false, new Map([["2026-12-11", false]]))).toBe(2);
    expect(leaveDays("2026-12-10", "2026-12-10", true, none)).toBe(0.5);
    expect(leaveDays("2026-12-12", "2026-12-12", true, none)).toBe(0); // Saturday
  });
  it("overlap and clamp", () => {
    expect(rangesOverlap("2026-01-01", "2026-01-05", "2026-01-05", "2026-01-09")).toBe(true);
    expect(rangesOverlap("2026-01-01", "2026-01-04", "2026-01-05", "2026-01-09")).toBe(false);
    expect(clampRange("2026-01-01", "2026-03-31", "2026-02-01", "2026-02-28")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(clampRange("2026-01-01", "2026-01-05", "2026-02-01", "2026-02-28")).toBeNull();
  });
  it("today in Sri Lanka rolls over at 18:30 UTC", () => {
    expect(todayIso(new Date("2026-12-10T18:29:00Z"))).toBe("2026-12-10");
    expect(todayIso(new Date("2026-12-10T18:31:00Z"))).toBe("2026-12-11");
  });
});

describe("staff attendance rules", () => {
  it("parses 24h times", () => {
    expect(parseTime("07:18")).toBe(438);
    expect(parseTime("7:05")).toBe(425);
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("7.30")).toBeNull();
    expect(normaliseTime("7:05")).toBe("07:05");
  });
  it("validates a day", () => {
    expect(validateStaffDay({ status: "PRESENT", arrival: "07:20", departure: "14:30" })).toBeNull();
    expect(validateStaffDay({ status: "PRESENT", arrival: "14:30", departure: "07:20" })).toMatch(/after arrival/);
    expect(validateStaffDay({ status: "ABSENT", arrival: "07:20" })).toMatch(/cannot have/);
    expect(validateStaffDay({ status: "LATE", arrival: "9am" })).toMatch(/Arrival/);
    expect(validateStaffDay({ status: "PRESENT" })).toBeNull();
  });
  it("summarises and measures lateness", () => {
    expect(summariseStaff(["PRESENT", "LATE", "ON_LEAVE", "ABSENT", "PRESENT"])).toEqual({ present: 2, late: 1, onLeave: 1, absent: 1, marked: 5 });
    expect(minutesLate("07:45")).toBe(15);
    expect(minutesLate("07:10")).toBe(0);
    expect(minutesLate(null)).toBe(0);
  });
});
