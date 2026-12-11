import { describe, expect, it } from "vitest";
import { isValidNic, nicMatches, normalizeNic, parseNic } from "@/lib/domain/nic";

describe("parseNic", () => {
  it("parses a new 12-digit female NIC (A. R. Rizna, born 14 Mar 2010)", () => {
    const info = parseNic("201057400123");
    expect(info).toMatchObject({ format: "new", birthYear: 2010, dayOfYear: 74, gender: "FEMALE" });
    expect(info?.dob).toEqual({ year: 2010, month: 3, day: 14 });
  });

  it("parses an old 9-digit + V NIC and normalises case/spaces", () => {
    const info = parseNic(" 851234567v ");
    expect(info).toMatchObject({ format: "old", normalized: "851234567V", birthYear: 1985, gender: "MALE" });
    // day 123 counting February as 29 days → 2 May
    expect(info?.dob).toEqual({ year: 1985, month: 5, day: 2 });
  });

  it("accepts X as the old-format suffix", () => {
    expect(isValidNic("851234567X")).toBe(true);
  });

  it("rejects wrong lengths and impossible day numbers", () => {
    expect(parseNic("19905123456")).toBeNull(); // 11 digits (import error example)
    expect(parseNic("851234567")).toBeNull();
    expect(parseNic("198500012345")).toBeNull(); // day 000
    expect(parseNic("198537012345")).toBeNull(); // day 370
    expect(parseNic("198550012345")).toBeNull(); // female day 0
  });

  it("treats day 60 as 29 Feb and rejects it in a non-leap year", () => {
    expect(parseNic("200006012345")?.dob).toEqual({ year: 2000, month: 2, day: 29 });
    expect(parseNic("201006012345")?.dob).toBeNull();
  });
});

describe("nicMatches", () => {
  it("confirms date of birth and sex", () => {
    expect(nicMatches("201057400123", new Date(Date.UTC(2010, 2, 14)), "FEMALE")).toBe(true);
    expect(nicMatches("201057400123", new Date(Date.UTC(2010, 2, 14)), "MALE")).toBe(false);
    expect(nicMatches("201057400123", new Date(Date.UTC(2010, 2, 15)), "FEMALE")).toBe(false);
  });
});

describe("normalizeNic", () => {
  it("uppercases and strips spaces", () => {
    expect(normalizeNic("85 1234 567v")).toBe("851234567V");
  });
});
