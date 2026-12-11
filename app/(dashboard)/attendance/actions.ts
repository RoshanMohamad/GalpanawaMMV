"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { addDays, leaveDays, parseIso, todayIso, toIso } from "@/lib/domain/calendar";
import { normaliseTime, validateStaffDay, type StaffStatus } from "@/lib/domain/staffAttendance";
import { loadOverrides, loadRegister } from "@/lib/attendance/queries";

import { TEACHER_EDIT_DAYS } from "@/lib/attendance/rules";

const registerSchema = z.object({
  classId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  exceptions: z.record(z.string(), z.enum(["ABSENT", "LATE"])),
});

export type RegisterResult = { ok: true; absent: number; late: number; present: number } | { ok: false; error: string };

/**
 * R-12: save a class register. Only absences and late marks are stored; everyone else is present.
 * The submission row records that the day was marked, so "all present" differs from "not marked yet".
 */
export async function saveRegister(input: z.input<typeof registerSchema>): Promise<RegisterResult> {
  try {
    const user = await authorize("attendance.mark");
    const v = registerSchema.parse(input);
    const when = parseIso(v.date);
    if (!when) throw new UserFacingError("That is not a valid date.");
    const today = todayIso();
    if (v.date > today) throw new UserFacingError("You cannot mark attendance for a future date.");
    if (user.role === "CLASS_TEACHER" && v.date < addDays(today, -TEACHER_EDIT_DAYS)) {
      throw new UserFacingError(`Class teachers can change attendance for the last ${TEACHER_EDIT_DAYS} days. Ask the Admin Clerk or Principal.`);
    }
    const reg = await loadRegister(user, v.classId, v.date);
    if (!reg) throw new UserFacingError("You cannot mark attendance for this class.");
    if (Number(v.date.slice(0, 4)) !== reg.cls.year) throw new UserFacingError(`Class ${reg.cls.label} belongs to ${reg.cls.year}; this date is in another year.`);
    if (!reg.isSchoolDay) throw new UserFacingError(`${reg.holidayNote ?? "This is not a school day"}. If school was open, the Principal can mark it open in Settings › School calendar.`);
    if (reg.students.length === 0) throw new UserFacingError("There are no students in this class.");
    const valid = new Set(reg.students.map((s) => s.enrolmentId));
    for (const id of Object.keys(v.exceptions)) if (!valid.has(id)) throw new UserFacingError("A student in the list is not in this class.");

    const ids = [...valid];
    const entries = Object.entries(v.exceptions);
    await db.$transaction(async (tx) => {
      const before = await tx.attendanceSubmission.findUnique({ where: { classId_date: { classId: v.classId, date: when } } });
      const old = await tx.studentAttendance.findMany({ where: { date: when, enrolmentId: { in: ids } } });
      await tx.studentAttendance.deleteMany({ where: { date: when, enrolmentId: { in: ids } } });
      if (entries.length) await tx.studentAttendance.createMany({ data: entries.map(([enrolmentId, status]) => ({ date: when, enrolmentId, status })) });
      await tx.attendanceSubmission.upsert({
        where: { classId_date: { classId: v.classId, date: when } },
        create: { classId: v.classId, date: when, submittedById: user.id },
        update: { submittedById: user.id, submittedAt: new Date() },
      });
      if (before) {
        await writeAudit(tx, {
          userId: user.id,
          action: "attendance.resubmit",
          entity: "AttendanceSubmission",
          entityId: before.id,
          summary: `Register ${reg.cls.label} ${v.date} changed: ${old.length} → ${entries.length} absent/late`,
          before: Object.fromEntries(old.map((o) => [o.enrolmentId, o.status])),
          after: v.exceptions,
        });
      }
    });
    revalidatePath("/attendance", "layout");
    const absent = entries.filter(([, s]) => s === "ABSENT").length;
    const late = entries.length - absent;
    return { ok: true, absent, late, present: reg.students.length - entries.length };
  } catch (err) {
    return { ok: false, error: actionError(err).error ?? "Could not save the register." };
  }
}

// ───────────── Staff arrival / departure (R-14) ─────────────

const STATUSES = ["PRESENT", "LATE", "ON_LEAVE", "ABSENT"] as const;

export async function saveStaffDay(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("staffAttendance.enter");
    const date = String(fd.get("date") ?? "");
    const when = parseIso(date);
    if (!when) throw new UserFacingError("Choose a valid date.");
    if (date > todayIso()) throw new UserFacingError("You cannot record staff attendance for a future date.");

    const rows: { staffId: string; status: StaffStatus; arrival: string | null; departure: string | null }[] = [];
    const clear: string[] = [];
    for (const [key, value] of fd.entries()) {
      if (!key.startsWith("st_")) continue;
      const staffId = key.slice(3);
      const status = String(value);
      if (status === "") {
        clear.push(staffId);
        continue;
      }
      if (!(STATUSES as readonly string[]).includes(status)) throw new UserFacingError("Invalid status.");
      const arrival = String(fd.get(`in_${staffId}`) ?? "").trim();
      const departure = String(fd.get(`out_${staffId}`) ?? "").trim();
      const err = validateStaffDay({ status: status as StaffStatus, arrival, departure });
      if (err) {
        const s = await db.staff.findUnique({ where: { id: staffId }, select: { fullName: true } });
        throw new UserFacingError(`${s?.fullName ?? "A staff member"}: ${err}`);
      }
      rows.push({ staffId, status: status as StaffStatus, arrival: arrival ? normaliseTime(arrival) : null, departure: departure ? normaliseTime(departure) : null });
    }

    await db.$transaction(async (tx) => {
      const existing = await tx.staffAttendance.count({ where: { date: when } });
      for (const r of rows) {
        const data = { status: r.status, arrivalTime: r.arrival, departureTime: r.departure };
        await tx.staffAttendance.upsert({ where: { date_staffId: { date: when, staffId: r.staffId } }, create: { date: when, staffId: r.staffId, ...data }, update: data });
      }
      if (clear.length) await tx.staffAttendance.deleteMany({ where: { date: when, staffId: { in: clear } } });
      await writeAudit(tx, { userId: user.id, action: existing ? "staffAttendance.update" : "staffAttendance.create", entity: "StaffAttendance", summary: `Staff attendance ${date}: ${rows.length} recorded${clear.length ? `, ${clear.length} cleared` : ""}` });
    });
    revalidatePath("/attendance", "layout");
    return { ok: true, message: `Saved ${rows.length} staff for ${date}.` };
  } catch (err) {
    return actionError(err);
  }
}

// ───────────── Leave (R-15) ─────────────

const leaveSchema = z
  .object({
    staffId: z.string().optional(),
    leaveTypeId: z.string().min(1, "Choose the leave type"),
    fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the first day"),
    toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the last day"),
    halfDay: z.literal("on").optional(),
    reason: z.string().trim().max(300).optional(),
  })
  .refine((v) => v.fromDate <= v.toDate, { message: "The last day is before the first day", path: ["toDate"] });

/** Staff request their own leave; clerks enter it for anyone. Leave entered by the Principal is approved straight away. */
export async function requestLeave(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("leave.request");
    const v = leaveSchema.parse(Object.fromEntries(fd.entries()));
    const canEnterForOthers = user.role !== "CLASS_TEACHER";
    const staffId = canEnterForOthers ? v.staffId || user.staffId : user.staffId;
    if (!staffId) throw new UserFacingError(canEnterForOthers ? "Choose the staff member." : "Your account is not linked to a staff record. Ask the Principal.");
    if (v.halfDay && v.fromDate !== v.toDate) throw new UserFacingError("A half-day leave must be for a single day.");

    await db.$transaction(async (tx) => {
      const staff = await tx.staff.findFirst({ where: { id: staffId, deletedAt: null } });
      if (!staff) throw new UserFacingError("Staff member not found.");
      const type = await tx.leaveType.findFirst({ where: { id: v.leaveTypeId, isActive: true } });
      if (!type) throw new UserFacingError("That leave type is not available.");
      const clash = await tx.leave.findFirst({ where: { staffId, rejectedAt: null, fromDate: { lte: parseIso(v.toDate)! }, toDate: { gte: parseIso(v.fromDate)! } } });
      if (clash) throw new UserFacingError(`${staff.fullName} already has leave from ${toIso(clash.fromDate)} to ${toIso(clash.toDate)} that overlaps these dates.`);
      const overrides = await loadOverrides(v.fromDate, v.toDate);
      if (leaveDays(v.fromDate, v.toDate, !!v.halfDay, overrides) === 0) throw new UserFacingError("Those dates contain no school days (weekend or holiday).");
      const autoApprove = user.role === "PRINCIPAL";
      const leave = await tx.leave.create({
        data: {
          staffId,
          leaveTypeId: type.id,
          fromDate: parseIso(v.fromDate)!,
          toDate: parseIso(v.toDate)!,
          halfDay: !!v.halfDay,
          reason: v.reason || null,
          ...(autoApprove ? { approvedById: user.id, approvedAt: new Date() } : {}),
        },
      });
      await writeAudit(tx, { userId: user.id, action: autoApprove ? "leave.create.approved" : "leave.create", entity: "Leave", entityId: leave.id, summary: `${type.name} leave for ${staff.staffNo}: ${v.fromDate} to ${v.toDate}${v.halfDay ? " (half day)" : ""}`, after: { type: type.name, from: v.fromDate, to: v.toDate } });
    });
    revalidatePath("/attendance", "layout");
    return { ok: true, message: user.role === "PRINCIPAL" ? "Leave recorded and approved." : "Leave submitted for the Principal's approval." };
  } catch (err) {
    return actionError(err);
  }
}

async function decide(fd: FormData, approve: boolean): Promise<ActionState> {
  try {
    const user = await authorize("leave.approve");
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const leave = await tx.leave.findUnique({ where: { id }, include: { staff: true, leaveType: true } });
      if (!leave) throw new UserFacingError("Leave not found.");
      if (leave.approvedAt || leave.rejectedAt) throw new UserFacingError("This leave was already decided.");
      await tx.leave.update({ where: { id }, data: approve ? { approvedById: user.id, approvedAt: new Date() } : { rejectedAt: new Date(), approvedById: user.id } });
      await writeAudit(tx, { userId: user.id, action: approve ? "leave.approve" : "leave.reject", entity: "Leave", entityId: id, summary: `${approve ? "Approved" : "Rejected"} ${leave.leaveType.name} leave for ${leave.staff.staffNo} (${toIso(leave.fromDate)} to ${toIso(leave.toDate)})` });
    });
    revalidatePath("/attendance", "layout");
    return { ok: true, message: approve ? "Approved." : "Rejected." };
  } catch (err) {
    return actionError(err);
  }
}
export async function approveLeave(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return decide(fd, true);
}
export async function rejectLeave(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return decide(fd, false);
}

/** Withdraw a request that has not been decided yet (own request, or clerk/Principal). */
export async function withdrawLeave(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("leave.request");
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const leave = await tx.leave.findUnique({ where: { id }, include: { staff: true } });
      if (!leave) throw new UserFacingError("Leave not found.");
      if (leave.approvedAt || leave.rejectedAt) throw new UserFacingError("Only requests that are still waiting can be withdrawn.");
      if (user.role === "CLASS_TEACHER" && leave.staffId !== user.staffId) throw new UserFacingError("You can only withdraw your own requests.");
      await tx.leave.delete({ where: { id } });
      await writeAudit(tx, { userId: user.id, action: "leave.withdraw", entity: "Leave", entityId: id, summary: `Leave request withdrawn for ${leave.staff.staffNo} (${toIso(leave.fromDate)} to ${toIso(leave.toDate)})` });
    });
    revalidatePath("/attendance", "layout");
    return { ok: true, message: "Request withdrawn." };
  } catch (err) {
    return actionError(err);
  }
}

