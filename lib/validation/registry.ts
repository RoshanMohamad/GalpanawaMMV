import { z } from "zod";
import { normalizeNic, parseNic } from "@/lib/domain/nic";

/** "YYYY-MM-DD" from <input type="date"> → UTC date-only value. */
export const dateField = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label}: enter a date`)
    .transform((s, ctx) => {
      const d = new Date(`${s}T00:00:00Z`);
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) {
        ctx.addIssue({ code: "custom", message: `${label}: not a real date` });
        return z.NEVER;
      }
      return d;
    });

const optionalText = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((s) => (s ? s : null));

const optionalDate = (label: string) =>
  z
    .string()
    .trim()
    .optional()
    .transform((s) => (s ? s : undefined))
    .pipe(dateField(label).optional())
    .transform((d) => d ?? null);

const optionalNic = z
  .string()
  .trim()
  .optional()
  .transform((s) => (s ? s : null))
  .refine((s) => s === null || parseNic(s) !== null, "NIC must be 9 digits + V/X, or 12 digits")
  .transform((s) => (s === null ? null : normalizeNic(s)));

export const GENDERS = ["MALE", "FEMALE"] as const;
export const MEDIUMS = ["TAMIL", "SINHALA", "ENGLISH"] as const;

export const studentSchema = z
  .object({
    admissionNo: z.string().trim().min(1, "Enter the admission number").max(30),
    fullName: z.string().trim().min(3, "Enter the full name").max(150),
    nameWithInitials: z.string().trim().min(2, "Enter the name with initials").max(100),
    nic: optionalNic,
    dob: dateField("Date of birth"),
    gender: z.enum(GENDERS, "Choose a gender"),
    religion: optionalText(40),
    admissionDate: dateField("Admission date"),
    address: optionalText(300),
  })
  .refine((v) => v.admissionDate >= v.dob, { message: "Admission date is before the date of birth", path: ["admissionDate"] });

export const guardianSchema = z.object({
  name: z.string().trim().min(2, "Enter the guardian's name").max(120),
  relationship: z.string().trim().min(2, "Enter the relationship (e.g. Father)").max(40),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((s) => (s ? s.replace(/[\s-]/g, "") : null))
    .refine((s) => s === null || /^\+?\d{9,12}$/.test(s), "Phone must be 9–12 digits"),
  nic: optionalNic,
  occupation: optionalText(80),
});

export const idSchema = z.object({ id: z.string().min(1) });

export const enrolSchema = z.object({
  studentId: z.string().min(1),
  classId: z.string().min(1, "Choose a class"),
});

export const leavingSchema = z.object({
  studentId: z.string().min(1),
  leavingDate: dateField("Leaving date"),
  leavingReason: z.string().trim().min(3, "Give a reason").max(200),
});

export const classSchema = z.object({
  year: z.coerce.number().int().min(2010).max(2040),
  grade: z.coerce.number().int().min(1).max(13),
  name: z
    .string()
    .trim()
    .min(1, "Enter the class name (e.g. A)")
    .max(20)
    .transform((s) => s.toUpperCase()),
  medium: z.enum(MEDIUMS),
  classTeacherId: z.string().optional().transform((s) => s || null),
});

export const classTeacherSchema = z.object({
  classId: z.string().min(1),
  classTeacherId: z.string().optional().transform((s) => s || null),
});

export const copyClassesSchema = z.object({
  fromYear: z.coerce.number().int().min(2010).max(2040),
  toYear: z.coerce.number().int().min(2010).max(2040),
});

export const STAFF_TYPES = ["TEACHING", "NON_TEACHING"] as const;
export const EXIT_TYPES = ["TRANSFER", "RETIREMENT", "RESIGNATION"] as const;

export const staffSchema = z.object({
  staffNo: z.string().trim().min(1, "Enter the staff number").max(30),
  fullName: z.string().trim().min(3, "Enter the full name").max(150),
  nameWithInitials: optionalText(100),
  nic: z
    .string()
    .trim()
    .min(1, "Staff must have an NIC")
    .refine((s) => parseNic(s) !== null, "NIC must be 9 digits + V/X, or 12 digits")
    .transform(normalizeNic),
  dob: optionalDate("Date of birth"),
  gender: z.enum(GENDERS, "Choose a gender"),
  type: z.enum(STAFF_TYPES),
  serviceGrade: optionalText(60),
  phone: optionalText(20),
  firstAppointmentDate: optionalDate("First appointment"),
  joinedSchoolDate: optionalDate("Date joined this school"),
});

export const qualificationSchema = z.object({
  staffId: z.string().min(1),
  kind: z.enum(["ACADEMIC", "PROFESSIONAL"]),
  title: z.string().trim().min(2, "Enter the qualification").max(150),
  institution: optionalText(150),
  year: z
    .string()
    .trim()
    .optional()
    .transform((s) => (s ? Number(s) : null))
    .refine((n) => n === null || (Number.isInteger(n) && n >= 1950 && n <= 2040), "Enter a valid year"),
});

export const staffPromotionSchema = z.object({
  staffId: z.string().min(1),
  fromGrade: z.string().trim().min(1, "Enter the previous grade").max(60),
  toGrade: z.string().trim().min(1, "Enter the new grade").max(60),
  effectiveDate: dateField("Effective date"),
});

export const staffExitSchema = z.object({
  staffId: z.string().min(1),
  exitType: z.enum(EXIT_TYPES, "Choose the exit type"),
  exitDate: dateField("Exit date"),
});

export const promotionSchema = z.object({
  fromClassId: z.string().min(1),
  toYear: z.coerce.number().int().min(2010).max(2040),
  leavingDate: optionalDate("Leaving date"),
  leavingReason: optionalText(200),
});
