import { describe, expect, it } from "vitest";
import { findDuplicateKeys, parseQualifications, parseStaffRow } from "@/lib/domain/staffImportRows";
import { markText, matchSubjectHeaders, parseMarksRow } from "@/lib/domain/marksImportRows";

const staff = {
  staffNo: "T-042",
  fullName: "Abdul Cader Mohamed Nazeer",
  nameWithInitials: "A. C. M. Nazeer",
  nic: "781234567v",
  gender: "Male",
  type: "Teaching",
  dob: "12/03/1978",
  firstAppointmentDate: "01/02/2003",
  joinedSchoolDate: "15/01/2010",
  academicQualifications: "B.Sc (University of Peradeniya, 2002)",
  professionalQualifications: "PGDE (NIE, 2006); Trained Teacher",
};

describe("parseStaffRow", () => {
  it("accepts a full row and normalises NIC, type and qualifications", () => {
    const r = parseStaffRow(staff);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.nic).toBe("781234567V");
    expect(r.value.type).toBe("TEACHING");
    expect(r.value.gender).toBe("MALE");
    expect(r.value.joinedSchoolDate?.toISOString()).toBe("2010-01-15T00:00:00.000Z");
    expect(r.value.qualifications).toEqual([
      { kind: "ACADEMIC", title: "B.Sc", institution: "University of Peradeniya", year: 2002 },
      { kind: "PROFESSIONAL", title: "PGDE", institution: "NIE", year: 2006 },
      { kind: "PROFESSIONAL", title: "Trained Teacher", institution: null, year: null },
    ]);
  });

  it("defaults type to Teaching and reads Non-teaching spellings", () => {
    const a = parseStaffRow({ ...staff, type: "" });
    const b = parseStaffRow({ ...staff, type: "non teaching" });
    expect(a.ok && a.value.type).toBe("TEACHING");
    expect(b.ok && b.value.type).toBe("NON_TEACHING");
  });

  it("requires staff no, name, NIC and gender", () => {
    const r = parseStaffRow({ nic: "123" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors).toEqual(
      expect.arrayContaining([
        "Staff no is required",
        "Full name is required",
        "NIC is not a valid old (9 digits + V/X) or new (12 digits) number",
        "Gender must be Male or Female",
      ]),
    );
  });

  it("needs exit date and exit type together", () => {
    const noType = parseStaffRow({ ...staff, exitDate: "01/01/2020" });
    const noDate = parseStaffRow({ ...staff, exitType: "transfer" });
    const bad = parseStaffRow({ ...staff, exitDate: "01/01/2020", exitType: "fired" });
    const good = parseStaffRow({ ...staff, exitDate: "01/01/2020", exitType: "Retirement" });
    expect(!noType.ok && noType.errors).toContain("Exit type is required when an exit date is given");
    expect(!noDate.ok && noDate.errors).toContain("Exit date is required when an exit type is given");
    expect(!bad.ok && bad.errors).toContain("Exit type must be Transfer, Retirement or Resignation");
    expect(good.ok && good.value.exitType).toBe("RETIREMENT");
  });

  it("rejects dates out of order", () => {
    const r = parseStaffRow({ ...staff, joinedSchoolDate: "01/01/2001" });
    expect(!r.ok && r.errors).toContain("Date joined this school is before the first appointment");
  });
});

describe("parseQualifications", () => {
  it("handles institution without year and year without institution", () => {
    const errors: string[] = [];
    expect(parseQualifications("Diploma (2004); B.A (Open University)", "ACADEMIC", errors)).toEqual([
      { kind: "ACADEMIC", title: "Diploma", institution: null, year: 2004 },
      { kind: "ACADEMIC", title: "B.A", institution: "Open University", year: null },
    ]);
    expect(errors).toEqual([]);
  });
});

describe("findDuplicateKeys", () => {
  it("flags the second use of a key", () => {
    const d = findDuplicateKeys([{ rowNumber: 2, key: "T-1" }, { rowNumber: 3, key: "T-2" }, { rowNumber: 4, key: "T-1" }], "Staff no");
    expect([...d]).toEqual([[4, "Staff no T-1 is already used on row 2 of this file"]]);
  });
});

describe("parseMarksRow", () => {
  it("reads marks, AB and skips blanks", () => {
    const r = parseMarksRow({ admissionNo: "2018/001", year: 2018, term: "2" }, { MATH: 78, TAM: "ab", ENG: "", SCI: "45.5" });
    expect(r).toEqual({
      ok: true,
      value: {
        admissionNo: "2018/001",
        year: 2018,
        term: 2,
        marks: [
          { header: "MATH", mark: 78, absent: false },
          { header: "TAM", mark: null, absent: true },
          { header: "SCI", mark: 45.5, absent: false },
        ],
      },
    });
  });

  it("reports bad marks and term; an all-blank row has no marks", () => {
    const r = parseMarksRow({ admissionNo: "X", year: 2018, term: 4 }, { MATH: 120 });
    expect(!r.ok && r.errors).toEqual(["Term must be 1, 2 or 3", 'MATH: "120" — A mark cannot be more than 100']);
    const empty = parseMarksRow({ admissionNo: "X", year: 2018, term: 1 }, { MATH: "" });
    expect(empty.ok && empty.value.marks).toEqual([]);
  });
});

describe("matchSubjectHeaders", () => {
  const subjects = [
    { id: "1", code: "MATH", name: "Mathematics" },
    { id: "2", code: "TAM", name: "Tamil Language" },
    { id: "3", code: "REL-I", name: "Religion" },
    { id: "4", code: "REL-C", name: "Religion" },
  ];
  it("matches by code or name and lists the rest", () => {
    const r = matchSubjectHeaders(["math", "Tamil  language", "Religion", "Art"], subjects);
    expect([...r.matched]).toEqual([
      ["math", "1"],
      ["Tamil  language", "2"],
    ]);
    expect(r.unknown).toEqual(["Religion", "Art"]);
  });
});

describe("markText", () => {
  it("formats marks for the audit log", () => {
    expect(markText({ mark: 75, absent: false })).toBe("75");
    expect(markText({ mark: null, absent: true })).toBe("AB");
    expect(markText(null)).toBe("");
  });
});
