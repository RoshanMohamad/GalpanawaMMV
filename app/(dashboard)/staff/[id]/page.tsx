import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/domain/dates";
import { addQualification, addStaffPromotion, clearStaffExit, recordStaffExit, removeQualification, updateStaff } from "../actions";
import { StaffFields } from "../StaffFields";

export const metadata: Metadata = { title: "Staff member" };
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export default async function StaffMemberPage({ params }: PageProps<"/staff/[id]">) {
  const user = await requireCapability("staff.view");
  const { id } = await params;
  const s = await db.staff.findFirst({
    where: { id, deletedAt: null },
    include: {
      qualifications: { where: { deletedAt: null }, orderBy: [{ kind: "asc" }, { year: "desc" }] },
      promotions: { orderBy: { effectiveDate: "desc" } },
      teachingAssignments: { include: { class: { include: { grade: true } }, subject: true, academicYear: true }, orderBy: { academicYear: { year: "desc" } }, take: 60 },
    },
  });
  if (!s) notFound();
  const canEdit = can(user.role, "registry.edit");

  return (
    <div className="flex flex-col gap-5">
      <Card
        title={s.fullName}
        subtitle={`Staff no ${s.staffNo} · ${s.type === "TEACHING" ? "Teaching" : "Non-teaching"}`}
        actions={s.exitDate ? <Pill tone="amber">{EXIT[s.exitType ?? "TRANSFER"]} {formatDate(s.exitDate)}</Pill> : <Pill tone="green">Serving</Pill>}
      >
        {canEdit ? (
          <ActionForm action={updateStaff} submitLabel="Save changes">
            <input type="hidden" name="id" value={s.id} />
            <StaffFields v={{ ...s, dob: iso(s.dob), firstAppointmentDate: iso(s.firstAppointmentDate), joinedSchoolDate: iso(s.joinedSchoolDate) }} />
          </ActionForm>
        ) : (
          <p className="text-sm text-muted">Read only.</p>
        )}
      </Card>

      <Card title="Qualifications">
        <Table head={["Type", "Qualification", "Institution", "Year", canEdit ? "" : null]}>
          {s.qualifications.map((q) => (
            <tr key={q.id}>
              <td>{q.kind === "ACADEMIC" ? "Academic" : "Professional"}</td>
              <td className="font-semibold">{q.title}</td>
              <td>{q.institution ?? "—"}</td>
              <td>{q.year ?? "—"}</td>
              {canEdit && (
                <td>
                  <ActionForm action={removeQualification} submitLabel="Remove" variant="danger" confirm="Remove this qualification?">
                    <input type="hidden" name="id" value={q.id} />
                  </ActionForm>
                </td>
              )}
            </tr>
          ))}
          {s.qualifications.length === 0 && <tr><td colSpan={5} className="text-muted">None recorded.</td></tr>}
        </Table>
        {canEdit && (
          <ActionForm action={addQualification} submitLabel="Add qualification" resetOnSuccess className="mt-4">
            <input type="hidden" name="staffId" value={s.id} />
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Type" name="kind">
                <select id="kind" name="kind" className={inputClass}>
                  <option value="ACADEMIC">Academic</option>
                  <option value="PROFESSIONAL">Professional</option>
                </select>
              </Field>
              <Field label="Qualification" name="title">
                <input id="title" name="title" className={inputClass} required />
              </Field>
              <Field label="Institution" name="institution">
                <input id="institution" name="institution" className={inputClass} />
              </Field>
              <Field label="Year" name="year">
                <input id="year" name="year" type="number" min={1950} max={2040} className={inputClass} />
              </Field>
            </div>
          </ActionForm>
        )}
      </Card>

      <Card title="Promotion history" subtitle="Recording a promotion also updates the current service grade.">
        <Table head={["Effective", "From", "To"]}>
          {s.promotions.map((p) => (
            <tr key={p.id}>
              <td>{formatDate(p.effectiveDate)}</td>
              <td>{p.fromGrade}</td>
              <td className="font-semibold">{p.toGrade}</td>
            </tr>
          ))}
          {s.promotions.length === 0 && <tr><td colSpan={3} className="text-muted">No promotions recorded.</td></tr>}
        </Table>
        {canEdit && (
          <ActionForm action={addStaffPromotion} submitLabel="Record promotion" resetOnSuccess className="mt-4">
            <input type="hidden" name="staffId" value={s.id} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="From grade" name="fromGrade">
                <input id="fromGrade" name="fromGrade" defaultValue={s.serviceGrade ?? ""} className={inputClass} required />
              </Field>
              <Field label="To grade" name="toGrade">
                <input id="toGrade" name="toGrade" className={inputClass} required />
              </Field>
              <Field label="Effective date" name="effectiveDate">
                <input id="effectiveDate" name="effectiveDate" type="date" className={inputClass} required />
              </Field>
            </div>
          </ActionForm>
        )}
      </Card>

      <Card title="Assigned subjects and classes" subtitle="Filled in from teaching assignments (Timetable module).">
        <Table head={["Year", "Class", "Subject", "Periods / week"]}>
          {s.teachingAssignments.map((a) => (
            <tr key={a.id}>
              <td>{a.academicYear.year}</td>
              <td>{a.class.grade.level}-{a.class.name}</td>
              <td>{a.subject.name}</td>
              <td>{a.periodsPerWeek}</td>
            </tr>
          ))}
          {s.teachingAssignments.length === 0 && <tr><td colSpan={4} className="text-muted">No assignments yet.</td></tr>}
        </Table>
      </Card>

      {canEdit && (
        <Card title="Transfer, retirement or resignation" subtitle="Deactivates their sign-in and removes them as class teacher for the current year. History is kept.">
          {s.exitDate ? (
            <ActionForm action={clearStaffExit} submitLabel="Undo exit" variant="secondary" confirm="Mark this person as serving again?">
              <input type="hidden" name="id" value={s.id} />
            </ActionForm>
          ) : (
            <ActionForm action={recordStaffExit} submitLabel="Record exit" variant="danger" confirm="Record that this staff member has left the school?">
              <input type="hidden" name="staffId" value={s.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Reason" name="exitType">
                  <select id="exitType" name="exitType" defaultValue="" className={inputClass} required>
                    <option value="" disabled>Choose…</option>
                    <option value="TRANSFER">Transfer</option>
                    <option value="RETIREMENT">Retirement</option>
                    <option value="RESIGNATION">Resignation</option>
                  </select>
                </Field>
                <Field label="Date" name="exitDate">
                  <input id="exitDate" name="exitDate" type="date" className={inputClass} required />
                </Field>
              </div>
            </ActionForm>
          )}
        </Card>
      )}
    </div>
  );
}

const EXIT = { TRANSFER: "Transferred", RETIREMENT: "Retired", RESIGNATION: "Resigned" } as const;
