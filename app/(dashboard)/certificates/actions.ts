"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { actionError, UserFacingError, type ActionState } from "@/lib/actions";
import { authorize } from "@/lib/auth/current-user";
import { todayIso } from "@/lib/domain/calendar";
import { CERT_LABEL, CONDUCT_OPTIONS, certificateBlocker } from "@/lib/domain/certificates";
import { nextSerial, snapshot } from "@/lib/certificates/service";

const extrasSchema = z.object({
  conduct: z.enum(CONDUCT_OPTIONS, { message: "Choose the conduct grade" }),
  remarks: z.string().trim().max(300).optional(),
  purpose: z.string().trim().max(200).optional(),
});

const createSchema = extrasSchema.extend({
  admissionNo: z.string().trim().min(1, "Enter the admission number"),
  kind: z.enum(["LEAVING", "CHARACTER"]),
});

/** R-31: the Admin Clerk (or Principal) drafts a certificate. The serial number is issued now and never reused. */
export async function createCertificate(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await authorize("certificates.draft");
    const v = createSchema.parse(Object.fromEntries(fd.entries()));
    id = await db.$transaction(async (tx) => {
      const student = await tx.student.findFirst({ where: { admissionNo: v.admissionNo, deletedAt: null } });
      if (!student) throw new UserFacingError(`No student with admission no ${v.admissionNo}.`);
      const blocker = certificateBlocker(v.kind, student);
      if (blocker) throw new UserFacingError(blocker);
      const data = await snapshot(tx, student.id, v.kind, v);
      const serialNo = await nextSerial(tx, v.kind, Number(todayIso().slice(0, 4)));
      const cert = await tx.certificate.create({ data: { studentId: student.id, kind: v.kind, serialNo, data, draftedById: user.id } });
      await writeAudit(tx, { userId: user.id, action: "certificate.draft", entity: "Certificate", entityId: cert.id, summary: `${CERT_LABEL[v.kind]} ${serialNo} drafted for ${student.admissionNo}` });
      return cert.id;
    });
    revalidatePath("/certificates", "layout");
  } catch (err) {
    return actionError(err);
  }
  redirect(`/certificates/view?id=${id}`);
}

/** Edit the wording choices and refresh the particulars from the registry. Only drafts can change. */
export async function updateCertificate(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await authorize("certificates.draft");
    const id = z.string().min(1).parse(fd.get("id"));
    const v = extrasSchema.parse(Object.fromEntries(fd.entries()));
    await db.$transaction(async (tx) => {
      const c = await tx.certificate.findUnique({ where: { id } });
      if (!c) throw new UserFacingError("Certificate not found.");
      if (c.status !== "DRAFT") throw new UserFacingError("Only a draft can be edited. A certificate waiting for sign-off or already signed is fixed.");
      const data = await snapshot(tx, c.studentId, c.kind, v);
      await tx.certificate.update({ where: { id }, data: { data } });
      await writeAudit(tx, { userId: user.id, action: "certificate.update", entity: "Certificate", entityId: id, summary: `${c.serialNo} edited`, before: c.data, after: data });
    });
    revalidatePath("/certificates", "layout");
    return { ok: true, message: "Draft updated from the latest student record." };
  } catch (err) {
    return actionError(err);
  }
}

async function transition(fd: FormData, action: "submit" | "sign" | "withdraw"): Promise<ActionState> {
  try {
    const user = await authorize(action === "sign" ? "certificates.sign" : "certificates.draft");
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const c = await tx.certificate.findUnique({ where: { id } });
      if (!c) throw new UserFacingError("Certificate not found.");
      if (c.status === "SIGNED") throw new UserFacingError("This certificate is already signed and issued.");
      if (action === "submit") {
        if (c.status !== "DRAFT") throw new UserFacingError("It is already waiting for sign-off.");
        await tx.certificate.update({ where: { id }, data: { status: "WAITING_SIGN_OFF" } });
      } else if (action === "withdraw") {
        await tx.certificate.update({ where: { id }, data: { status: "DRAFT" } });
      } else {
        await tx.certificate.update({ where: { id }, data: { status: "SIGNED", issuedById: user.id, issuedDate: new Date(`${todayIso()}T00:00:00Z`) } });
      }
      await writeAudit(tx, { userId: user.id, action: `certificate.${action}`, entity: "Certificate", entityId: id, summary: `${c.serialNo} ${action === "sign" ? "signed and issued" : action === "submit" ? "sent for sign-off" : "returned to draft"}` });
    });
    revalidatePath("/certificates", "layout");
    return { ok: true, message: action === "sign" ? "Signed and issued." : action === "submit" ? "Sent to the Principal for sign-off." : "Returned to draft." };
  } catch (err) {
    return actionError(err);
  }
}
export const submitCertificate = async (_p: ActionState, fd: FormData) => transition(fd, "submit");
export const signCertificate = async (_p: ActionState, fd: FormData) => transition(fd, "sign");
export const withdrawCertificate = async (_p: ActionState, fd: FormData) => transition(fd, "withdraw");

/** Unsigned certificates can be deleted. The serial number stays used. */
export async function deleteCertificate(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let ok = false;
  try {
    const user = await authorize("certificates.draft");
    const id = z.string().min(1).parse(fd.get("id"));
    await db.$transaction(async (tx) => {
      const c = await tx.certificate.findUnique({ where: { id } });
      if (!c) throw new UserFacingError("Certificate not found.");
      if (c.status === "SIGNED") throw new UserFacingError("A signed certificate cannot be deleted.");
      await tx.certificate.delete({ where: { id } });
      await writeAudit(tx, { userId: user.id, action: "certificate.delete", entity: "Certificate", entityId: id, summary: `${c.serialNo} deleted (serial number not reused)` });
    });
    revalidatePath("/certificates", "layout");
    ok = true;
  } catch (err) {
    return actionError(err);
  }
  if (ok) redirect("/certificates");
  return { ok: true };
}
