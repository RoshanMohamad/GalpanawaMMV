import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, Table, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/domain/dates";
import { studentScope } from "@/lib/registry/scope";
import { ACTIVITY_LABEL, activityLine } from "@/lib/domain/activities";
import { CERT_LABEL } from "@/lib/domain/certificates";
import Link from "next/link";
import { listClassOptions } from "@/lib/registry/queries";
import { addGuardian, clearLeaving, recordLeaving, removeGuardian, setEnrolment, updateStudent } from "../actions";
import { StudentFields, isoDate } from "../StudentFields";

export const metadata: Metadata = { title: "Student" };

export default async function StudentPage({ params }: PageProps<"/students/[id]">) {
  const user = await requireCapability("records.view");
  const { id } = await params;
  const student = await db.student.findFirst({
    where: { AND: [{ id, deletedAt: null }, studentScope(user)] },
    include: {
      guardians: { where: { deletedAt: null }, orderBy: { createdAt: "asc" } },
      enrolments: { orderBy: { academicYear: { year: "desc" } }, include: { class: { include: { grade: true } }, academicYear: true } },
      activities: { where: { deletedAt: null }, orderBy: { year: "desc" } },
      conductNotes: { where: { deletedAt: null }, orderBy: { date: "desc" }, take: 10 },
      certificates: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!student) notFound();
  const canEdit = can(user.role, "registry.edit");
  const classes = canEdit ? await listClassOptions() : [];

  return (
    <div className="flex flex-col gap-5">
      <Card
        title={student.fullName}
        subtitle={`${student.nameWithInitials} · Admission no ${student.admissionNo}`}
        actions={student.leavingDate ? <Pill tone="amber">Left {formatDate(student.leavingDate)}</Pill> : <Pill tone="green">At school</Pill>}
      >
        {canEdit ? (
          <ActionForm action={updateStudent} submitLabel="Save changes">
            <input type="hidden" name="id" value={student.id} />
            <StudentFields
              v={{ ...student, dob: isoDate(student.dob), admissionDate: isoDate(student.admissionDate) }}
            />
          </ActionForm>
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <Info label="Date of birth" value={formatDate(student.dob)} />
            <Info label="Gender" value={student.gender === "MALE" ? "Male" : "Female"} />
            <Info label="Admitted" value={formatDate(student.admissionDate)} />
            <Info label="Address" value={student.address ?? "—"} />
          </dl>
        )}
      </Card>

      <Card title="Class history" subtitle="One row per school year">
        <Table head={["Year", "Class", "Medium", "Outcome"]}>
          {student.enrolments.map((e) => (
            <tr key={e.id}>
              <td className="font-semibold">{e.academicYear.year}</td>
              <td>
                {e.class.grade.level}-{e.class.name}
              </td>
              <td>{e.class.medium.charAt(0) + e.class.medium.slice(1).toLowerCase()}</td>
              <td>{OUTCOME[e.status]}</td>
            </tr>
          ))}
          {student.enrolments.length === 0 && (
            <tr>
              <td colSpan={4} className="text-muted">
                Not placed in any class yet.
              </td>
            </tr>
          )}
        </Table>
        {canEdit && (
          <ActionForm action={setEnrolment} submitLabel="Place in class" className="mt-4 max-w-md">
            <input type="hidden" name="studentId" value={student.id} />
            <Field label="Place or move into a class (replaces that year's placement)" name="classId">
              <select id="classId" name="classId" defaultValue="" className={inputClass} required>
                <option value="" disabled>
                  Choose year and class…
                </option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.year} · {c.label}
                  </option>
                ))}
              </select>
            </Field>
          </ActionForm>
        )}
      </Card>

      <Card title="Co-curricular and conduct" subtitle="Sports, clubs, prefect posts, awards and remarks">
        <ul className="flex flex-col gap-1 text-sm">
          {student.activities.map((a) => (
            <li key={a.id}>
              <span className="font-mono text-xs text-muted">{a.year}</span> <Pill tone="navy">{ACTIVITY_LABEL[a.kind]}</Pill> {activityLine(a)}
            </li>
          ))}
          {student.activities.length === 0 && <li className="text-muted">No activities recorded.</li>}
        </ul>
        {student.conductNotes.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1 border-t border-line pt-3 text-sm">
            {student.conductNotes.map((n) => (
              <li key={n.id}>
                <span className="font-mono text-xs text-muted">{formatDate(n.date)}</span> {n.kind === "POSITIVE" ? <Pill tone="green">Positive</Pill> : <Pill tone="red">Discipline</Pill>} {n.note}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs">
          <Link href="/activities" className="text-navy hover:underline">
            Add or manage records
          </Link>
        </p>
      </Card>

      {can(user.role, "certificates.draft") && (
        <Card title="Certificates">
          <ul className="flex flex-col gap-1 text-sm">
            {student.certificates.map((c) => (
              <li key={c.id}>
                <Link href={`/certificates/view?id=${c.id}`} className="font-mono text-navy hover:underline">
                  {c.serialNo}
                </Link>{" "}
                {CERT_LABEL[c.kind]} · {c.status === "SIGNED" ? "issued" : c.status === "DRAFT" ? "draft" : "waiting for sign-off"}
              </li>
            ))}
            {student.certificates.length === 0 && <li className="text-muted">None yet.</li>}
          </ul>
          <p className="mt-3 flex gap-4 text-xs">
            {student.leavingDate && (
              <Link href="/certificates/new?kind=LEAVING" className="text-navy hover:underline">
                Draft leaving certificate
              </Link>
            )}
            <Link href="/certificates/new?kind=CHARACTER" className="text-navy hover:underline">
              Draft character certificate
            </Link>
          </p>
        </Card>
      )}

      <Card title="Guardians">
        <Table head={["Name", "Relationship", "Phone", canEdit ? "" : null]}>
          {student.guardians.map((g) => (
            <tr key={g.id}>
              <td className="font-semibold">{g.name}</td>
              <td>{g.relationship}</td>
              <td>{g.phone ?? "—"}</td>
              {canEdit && (
                <td>
                  <ActionForm action={removeGuardian} submitLabel="Remove" variant="danger" confirm="Remove this guardian?">
                    <input type="hidden" name="id" value={g.id} />
                  </ActionForm>
                </td>
              )}
            </tr>
          ))}
          {student.guardians.length === 0 && (
            <tr>
              <td colSpan={4} className="text-muted">
                No guardian recorded.
              </td>
            </tr>
          )}
        </Table>
        {canEdit && (
          <ActionForm action={addGuardian} submitLabel="Add guardian" resetOnSuccess className="mt-4">
            <input type="hidden" name="studentId" value={student.id} />
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Name" name="name">
                <input id="name" name="name" className={inputClass} required />
              </Field>
              <Field label="Relationship" name="relationship">
                <input id="relationship" name="relationship" placeholder="Father" className={inputClass} required />
              </Field>
              <Field label="Phone" name="phone">
                <input id="phone" name="phone" inputMode="tel" className={inputClass} />
              </Field>
              <Field label="Occupation (optional)" name="occupation">
                <input id="occupation" name="occupation" className={inputClass} />
              </Field>
            </div>
          </ActionForm>
        )}
      </Card>

      {canEdit && (
        <Card title="Leaving school" subtitle="Records the date and reason. The Leaving Certificate is issued from Certificates (Phase 7).">
          {student.leavingDate ? (
            <div className="flex flex-col gap-3 text-sm">
              <p>
                Left on <strong>{formatDate(student.leavingDate)}</strong> — {student.leavingReason}
              </p>
              <ActionForm action={clearLeaving} submitLabel="Undo (student did not leave)" variant="secondary" confirm="Remove the leaving date?">
                <input type="hidden" name="id" value={student.id} />
              </ActionForm>
            </div>
          ) : (
            <ActionForm action={recordLeaving} submitLabel="Record leaving" variant="danger" confirm="Record that this student has left the school?">
              <input type="hidden" name="studentId" value={student.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Date of leaving" name="leavingDate">
                  <input id="leavingDate" name="leavingDate" type="date" className={inputClass} required />
                </Field>
                <Field label="Reason" name="leavingReason">
                  <input id="leavingReason" name="leavingReason" placeholder="Transferred to another school" className={inputClass} required />
                </Field>
              </div>
            </ActionForm>
          )}
        </Card>
      )}
    </div>
  );
}

const OUTCOME = { ACTIVE: "In class", PROMOTED: "Promoted", REPEATED: "Repeated", LEFT: "Left", COMPLETED: "Completed Grade 13" } as const;

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
