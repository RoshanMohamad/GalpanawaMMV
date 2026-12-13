import { z } from "zod";
import { newPasswordSchema } from "./auth";

const year = z.coerce.number().int().min(2010, "Year must be 2010 or later").max(2040, "Year must be 2040 or earlier");
const mark = z.coerce.number().int("Use a whole number").min(1, "Must be at least 1").max(100, "Must be at most 100");

export const gradeScaleSchema = z
  .object({ effectiveFromYear: year, A: mark, B: mark, C: mark, S: mark })
  .refine((v) => v.A > v.B && v.B > v.C && v.C > v.S, {
    message: "Minimum marks must go down from A to S (e.g. 75, 65, 50, 35)",
    path: ["A"],
  });

export const periodConfigSchema = z
  .object({
    effectiveFromYear: year,
    gradeFrom: z.coerce.number().int().min(1).max(13),
    gradeTo: z.coerce.number().int().min(1).max(13),
    daysPerWeek: z.coerce.number().int().min(1).max(6),
    periodsPerDay: z.coerce.number().int().min(1).max(12),
  })
  .refine((v) => v.gradeFrom <= v.gradeTo, { message: "“From grade” must not be after “to grade”", path: ["gradeTo"] });

export const namedItemSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(60, "Name is too long"),
});

export const toggleSchema = z.object({ id: z.string().min(1), isActive: z.enum(["true", "false"]) });

export const olRuleSchema = z.object({
  effectiveFromYear: year,
  minPasses: z.coerce.number().int().min(1).max(9),
  minCredits: z.coerce.number().int().min(0).max(9),
  requireFirstLanguage: z.literal("on").optional(),
  requireMathematics: z.literal("on").optional(),
  notes: z.string().trim().max(300).optional(),
});

export const MEDIUMS = ["TAMIL", "SINHALA", "ENGLISH"] as const;

export const cutoffSchema = z.object({
  year,
  district: z.string().trim().min(2, "Enter the district").max(40),
  medium: z.enum(MEDIUMS),
  cutoff: z.coerce.number().int().min(1, "Cut-off must be positive").max(200, "Scholarship is marked out of 200"),
});

export const rulesSchema = z.object({
  lateCountsAsPresent: z.literal("on").optional(),
  flagAbsentOnRankLists: z.literal("on").optional(),
});

export const ROLES = ["PRINCIPAL", "ADMIN_CLERK", "CLASS_TEACHER"] as const;

const optionalStaffId = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || null);

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "At least 3 characters")
    .max(40)
    .regex(/^[a-z0-9._-]+$/, "Use lowercase letters, numbers, dots, dashes or underscores"),
  displayName: z.string().trim().min(2, "Enter the person’s name").max(80),
  role: z.enum(ROLES),
  /** Staff record this account belongs to; blank = not linked. Class Teachers must be linked to see their class. */
  staffId: optionalStaffId,
}).refine((v) => v.role !== "CLASS_TEACHER" || v.staffId, { message: "Choose the teacher’s staff record — a Class Teacher sees only the class they are class teacher of.", path: ["staffId"] });

export const linkStaffSchema = z.object({ userId: z.string().min(1), staffId: optionalStaffId });

export const userIdSchema = z.object({ userId: z.string().min(1) });

export { newPasswordSchema };
