import { describe, expect, it } from "vitest";
import { buildCertificateData, certificateBlocker, durationText, formatSerial, parseSerial } from "@/lib/domain/certificates";
import { activityLine, countByKind } from "@/lib/domain/activities";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("serial numbers", () => {
  it("formats and parses", () => {
    expect(formatSerial("LEAVING", 2026, 7)).toBe("LC-2026-0007");
    expect(formatSerial("CHARACTER", 2026, 12345)).toBe("CC-2026-12345");
    expect(parseSerial("LC-2026-0007")).toEqual({ kind: "LEAVING", year: 2026, n: 7 });
    expect(parseSerial("XX-2026-1")).toBeNull();
  });
});

describe("durationText", () => {
  it("counts whole months", () => {
    expect(durationText(d("2013-01-07"), d("2024-12-15"))).toBe("11 years 11 months");
    expect(durationText(d("2020-01-31"), d("2020-02-28"))).toBe("less than a month");
    expect(durationText(d("2020-01-15"), d("2021-01-15"))).toBe("1 year");
    expect(durationText(d("2024-05-01"), d("2020-01-01"))).toBe("less than a month");
  });
});

describe("certificateBlocker", () => {
  const s = { leavingDate: null as Date | null, admissionDate: d("2013-01-07") };
  it("leaving certificate needs a leaving date after admission", () => {
    expect(certificateBlocker("LEAVING", s)).toMatch(/date of leaving/);
    expect(certificateBlocker("LEAVING", { ...s, leavingDate: d("2012-01-01") })).toMatch(/before the admission/);
    expect(certificateBlocker("LEAVING", { ...s, leavingDate: d("2020-01-01") })).toBeNull();
  });
  it("character certificate has no such need", () => expect(certificateBlocker("CHARACTER", s)).toBeNull());
});

describe("buildCertificateData", () => {
  const s = { fullName: "Mohamed Rizwan Fathima Rizna", nameWithInitials: "M. R. F. Rizna", admissionNo: "A-1", dob: d("2008-03-12"), admissionDate: d("2013-01-07"), leavingDate: d("2024-12-15"), leavingReason: "Transferred" };
  it("leaving: keeps reason, drops purpose and activities", () => {
    const x = buildCertificateData("LEAVING", s, { lastClass: "11-A", conduct: "Good", purpose: "ignored", activities: ["x"] }, d("2026-01-01"));
    expect(x).toMatchObject({ leavingReason: "Transferred", purpose: null, activities: [], schoolPeriod: "11 years 11 months", dob: "2008-03-12" });
  });
  it("character: keeps purpose and activities, ends at today when still enrolled", () => {
    const x = buildCertificateData("CHARACTER", { ...s, leavingDate: null }, { lastClass: "10-B", conduct: "Excellent", purpose: " Visa application ", activities: ["Football"] }, d("2026-01-07"));
    expect(x).toMatchObject({ leavingReason: null, purpose: "Visa application", activities: ["Football"], leavingDate: null, schoolPeriod: "13 years" });
  });
});

describe("activities", () => {
  it("formats lines and counts kinds", () => {
    expect(activityLine({ title: "Football", level: "Provincial", position: "2nd place" })).toBe("Football (Provincial, 2nd place)");
    expect(activityLine({ title: "Library club", level: null, position: null })).toBe("Library club");
    expect(countByKind([{ kind: "SPORT" }, { kind: "SPORT" }, { kind: "AWARD" }]).SPORT).toBe(2);
  });
});

import { certificateParagraphs } from "@/lib/domain/certificates";

describe("certificateParagraphs", () => {
  const base = { fullName: "A B", nameWithInitials: "A. B.", admissionNo: "N1", dob: "2008-03-12", admissionDate: "2013-01-07", leavingDate: "2024-12-15", leavingReason: "Transferred", lastClass: "11-A", schoolPeriod: "11 years 11 months", conduct: "Good", remarks: null, purpose: null, activities: [] as string[] };
  it("leaving certificate", () => {
    const p = certificateParagraphs("LEAVING", base);
    expect(p[0]).toContain("born on 12/03/2008");
    expect(p[0]).toContain("from 07/01/2013 to 15/12/2024");
    expect(p.join(" ")).toContain("Reason for leaving: Transferred.");
    expect(p.join(" ")).toContain("were good.");
  });
  it("character certificate for a current student mentions activities and purpose", () => {
    const p = certificateParagraphs("CHARACTER", { ...base, leavingDate: null, leavingReason: null, activities: ["Football (Zonal)"], purpose: "Visa" });
    expect(p[0]).toContain("is a student");
    expect(p[0]).toContain("to date");
    expect(p.join(" ")).toContain("Football (Zonal)");
    expect(p.join(" ")).toContain("purpose of: Visa");
  });
});
