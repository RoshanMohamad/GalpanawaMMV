import { describe, expect, it } from "vitest";
import { findDuplicateAdmissions, parseDateCell, parseStudentRow } from "@/lib/domain/importRows";

const good = {
  admissionNo: "2018/001",
  fullName: "Mohamed Rizwan Fathima Rizna",
  nameWithInitials: "M. R. F. Rizna",
  gender: "female",
  dob: "12/03/2008",
  admissionDate: "2013-01-07",
  year: 2018,
  grade: 6,
  class: "a",
  guardianName: "M. Rizwan",
  guardianPhone: "0771234567",
};

describe("parseDateCell", () => {
  it("reads DD/MM/YYYY, ISO, Excel Date and serial", () => {
    expect(parseDateCell("12/03/2008")?.toISOString()).toBe("2008-03-12T00:00:00.000Z");
    expect(parseDateCell("2013-01-07")?.toISOString()).toBe("2013-01-07T00:00:00.000Z");
    expect(parseDateCell(new Date(Date.UTC(2020, 4, 1, 3)))?.toISOString()).toBe("2020-05-01T00:00:00.000Z");
    expect(parseDateCell(45000)?.toISOString()).toBe("2023-03-15T00:00:00.000Z");
  });
  it("rejects impossible dates", () => {
    expect(parseDateCell("31/02/2008")).toBeNull();
    expect(parseDateCell("nonsense")).toBeNull();
  });
});

describe("parseStudentRow", () => {
  it("accepts a good row and normalises it", () => {
    const r = parseStudentRow(good);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.gender).toBe("FEMALE");
      expect(r.value.enrolment).toEqual({ year: 2018, grade: 6, className: "A", medium: "TAMIL" });
      expect(r.value.guardian?.name).toBe("M. Rizwan");
    }
  });
  it("reports every problem in a bad row", () => {
    const r = parseStudentRow({ ...good, admissionNo: "", gender: "x", dob: "31/02/2008", nic: "123" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.length).toBeGreaterThanOrEqual(4);
  });
  it("allows no enrolment and no NIC (most students have none)", () => {
    const r = parseStudentRow({ ...good, year: "", grade: "", class: "" });
    expect(r.ok && r.value.enrolment).toBeNull();
    expect(r.ok && r.value.nic).toBeNull();
  });
  it("rejects admission before birth", () => {
    expect(parseStudentRow({ ...good, admissionDate: "01/01/2000" }).ok).toBe(false);
  });
});

describe("findDuplicateAdmissions", () => {
  it("flags later repeats only", () => {
    const d = findDuplicateAdmissions([
      { rowNumber: 2, admissionNo: "A1" },
      { rowNumber: 3, admissionNo: "A2" },
      { rowNumber: 4, admissionNo: "A1" },
    ]);
    expect([...d.keys()]).toEqual([4]);
  });
});
