import { describe, expect, it } from "vitest";
import { classifyQuery, escapeLike } from "@/lib/domain/searchQuery";

describe("classifyQuery", () => {
  it("empty", () => expect(classifyQuery("   ").kind).toBe("empty"));
  it("old and new NICs", () => {
    expect(classifyQuery("851234567v").kind).toBe("nic");
    expect(classifyQuery("198512345678").kind).toBe("nic");
    expect(classifyQuery("851234567v").nic).toBe("851234567V");
  });
  it("long digit strings are index/number searches", () => expect(classifyQuery("3012345").kind).toBe("number"));
  it("codes with digits and no spaces are admission numbers", () => {
    expect(classifyQuery("2018/044").kind).toBe("admission");
    expect(classifyQuery("DEMO-2018-0001").kind).toBe("admission");
  });
  it("names, including with initials", () => {
    expect(classifyQuery("rizna").kind).toBe("name");
    expect(classifyQuery("  M.  R.  Rizna ").words).toEqual(["M.", "R.", "Rizna"]);
  });
});

describe("escapeLike", () => {
  it("escapes wildcards", () => expect(escapeLike("50%_x")).toBe("50\\%\\_x"));
});
