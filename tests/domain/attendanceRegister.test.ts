import { describe, expect, it } from "vitest";
import { dayLabel, registerCell } from "@/lib/domain/attendanceRegister";

describe("registerCell", () => {
  const marked = new Set(["2026-03-02", "2026-03-03", "2026-03-04"]);
  const ex = new Map<string, "ABSENT" | "LATE">([
    ["2026-03-03", "ABSENT"],
    ["2026-03-04", "LATE"],
  ]);
  it("shows present, absent and late on marked days", () => {
    expect(registerCell("2026-03-02", marked, ex)).toBe("P");
    expect(registerCell("2026-03-03", marked, ex)).toBe("A");
    expect(registerCell("2026-03-04", marked, ex)).toBe("L");
  });
  it("leaves an unmarked day blank, never present", () => {
    expect(registerCell("2026-03-05", marked, ex)).toBe("");
  });
  it("labels days without a leading zero", () => {
    expect(dayLabel("2026-03-09")).toBe("9");
    expect(dayLabel("2026-03-31")).toBe("31");
  });
});
