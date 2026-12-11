import { describe, expect, it } from "vitest";
import { formatDate, formatLongDate, greeting, parseDisplayDate } from "@/lib/domain/dates";

describe("dates", () => {
  it("formats as DD/MM/YYYY in Asia/Colombo", () => {
    // 2026-12-04 20:00 UTC is already 5 December in Sri Lanka (UTC+5:30)
    expect(formatDate(new Date("2026-12-04T20:00:00Z"))).toBe("05/12/2026");
    expect(formatDate(null)).toBe("—");
  });

  it("formats the long date used in page headers", () => {
    expect(formatLongDate(new Date("2026-12-04T03:00:00Z"))).toBe("Friday, 4 December 2026");
  });

  it("parses DD/MM/YYYY and rejects impossible dates", () => {
    expect(parseDisplayDate("14/03/2010")?.toISOString()).toBe("2010-03-14T00:00:00.000Z");
    expect(parseDisplayDate("31/02/2008")).toBeNull();
    expect(parseDisplayDate("2010-03-14")).toBeNull();
  });

  it("greets by Sri Lankan time of day", () => {
    expect(greeting(new Date("2026-12-04T02:00:00Z"))).toBe("Good morning"); // 7:30 AM
    expect(greeting(new Date("2026-12-04T08:00:00Z"))).toBe("Good afternoon"); // 1:30 PM
    expect(greeting(new Date("2026-12-04T13:00:00Z"))).toBe("Good evening"); // 6:30 PM
  });
});
