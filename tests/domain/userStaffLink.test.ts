import { describe, expect, it } from "vitest";
import { createUserSchema, linkStaffSchema } from "@/lib/validation/settings";

describe("user ↔ staff link (R-32 own-class scoping)", () => {
  it("requires a staff record for a Class Teacher account", () => {
    const r = createUserSchema.safeParse({ username: "t.nazeera", displayName: "Nazeera", role: "CLASS_TEACHER", staffId: "" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["staffId"]);
  });

  it("lets other roles stay unlinked and turns blank into null", () => {
    const r = createUserSchema.parse({ username: "clerk.fathima", displayName: "Fathima", role: "ADMIN_CLERK", staffId: "" });
    expect(r.staffId).toBeNull();
    expect(linkStaffSchema.parse({ userId: "u1", staffId: "" }).staffId).toBeNull();
  });

  it("keeps a chosen staff record", () => {
    const r = createUserSchema.parse({ username: "t.nazeera", displayName: "Nazeera", role: "CLASS_TEACHER", staffId: "s1" });
    expect(r.staffId).toBe("s1");
  });
});
