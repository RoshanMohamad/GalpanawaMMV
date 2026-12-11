import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, Topbar } from "@/components/shell/Topbar";
import { Card, Pill, Table, buttonClass, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { classScope } from "@/lib/registry/scope";
import { listClassOptions, listYears } from "@/lib/registry/queries";
import { SEARCH_PAGE_SIZE, searchIndexNumber, searchStaff, searchStudents, studentsWithAInSubject, teachersForSubject } from "@/lib/search/queries";

export const metadata: Metadata = { title: "Search" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** Figma 05, 22. One page for R-25–R-29; every query runs on the server with the same own-class rules as the lists. */
export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const user = await requireCapability("records.view");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const year = Number(str(sp.year)) || null;
  const classId = str(sp.classId);
  const subject = str(sp.subject).trim();
  const includeLeft = str(sp.left) === "1";
  const page = Math.max(1, Number(str(sp.page)) || 1);
  const hasQuery = !!(q || year || classId);

  const [years, classes] = await Promise.all([listYears(), listClassOptions({ ...classScope(user), ...(year ? { academicYear: { year } } : {}) })]);
  const [students, staff, index, teachers, aStudents] = await Promise.all([
    hasQuery ? searchStudents(user, { q, year, classId: classId || undefined, includeLeft, page }) : null,
    q ? searchStaff(user, q, 10) : [],
    q ? searchIndexNumber(user, q) : [],
    subject ? teachersForSubject(user, subject) : [],
    subject ? studentsWithAInSubject(user, subject, year) : [],
  ]);

  const pages = students ? Math.max(1, Math.ceil(students.total / SEARCH_PAGE_SIZE)) : 1;
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (year) u.set("year", String(year));
    if (classId) u.set("classId", classId);
    if (subject) u.set("subject", subject);
    if (includeLeft) u.set("left", "1");
    u.set("page", String(p));
    return u.toString();
  };

  return (
    <>
      <Topbar title="Search" subtitle="Any student or staff record, 2010–2040, in seconds" />
      <PageBody>
        <Card>
          <form method="get" className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-64 flex-1 flex-col gap-1 text-xs font-medium">
              Name, admission no, NIC or exam index no
              <input name="q" defaultValue={q} autoFocus className={inputClass} placeholder="e.g. rizna, 2018/044, 851234567V, 3012345" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              Year
              <select name="year" defaultValue={year ?? ""} className={inputClass}>
                <option value="">Any year</option>
                {years.map((y) => (
                  <option key={y.id} value={y.year}>
                    {y.year}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              Class
              <select name="classId" defaultValue={classId} className={inputClass}>
                <option value="">Any class</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({c.year})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium">
              Subject (teachers, and students with an A)
              <input name="subject" defaultValue={subject} className={inputClass} placeholder="e.g. Mathematics" />
            </label>
            <label className="flex items-center gap-2 pb-2.5 text-xs font-medium">
              <input type="checkbox" name="left" value="1" defaultChecked={includeLeft} /> Include students who left
            </label>
            <button type="submit" className={buttonClass("primary")}>
              Search
            </button>
          </form>
        </Card>

        {!hasQuery && !subject && (
          <Card title="What you can search">
            <ul className="list-disc space-y-1 pl-5 text-sm">
              <li>Part of a name, or the name with initials — “rizna”, “M. R. Rizna”</li>
              <li>Admission number or NIC (old or new format)</li>
              <li>National exam index number (Scholarship, O/L, A/L)</li>
              <li>Pick a year and class to list “11-A in 2018”</li>
              <li>Type a subject to find its teachers and the students who scored an A</li>
            </ul>
          </Card>
        )}

        {index.length > 0 && (
          <Card title="Exam index number matches">
            <Table head={["Exam", "Year", "Index no", "Student", "Admission no"]}>
              {index.map((r) => (
                <tr key={`${r.kind}-${r.year}-${r.indexNo}`}>
                  <td>{r.kind}</td>
                  <td>{r.year}</td>
                  <td className="font-mono text-xs">{r.indexNo}</td>
                  <td>
                    <Link href={`/students/${r.studentId}`} className="font-semibold text-navy hover:underline">
                      {r.studentName}
                    </Link>
                  </td>
                  <td className="font-mono text-xs">{r.admissionNo}</td>
                </tr>
              ))}
            </Table>
          </Card>
        )}

        {students && (
          <Card title={`Students (${students.total.toLocaleString("en-GB")})`} subtitle={year ? `Enrolled in ${year}${classId ? " in the chosen class" : ""}` : undefined}>
            <Table head={["Admission no", "Name", "Class", "NIC", "Status"]}>
              {students.hits.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono text-xs">{s.admissionNo}</td>
                  <td>
                    <Link href={`/students/${s.id}`} className="font-semibold text-navy hover:underline">
                      {s.fullName}
                    </Link>
                    <p className="text-xs text-muted">{s.nameWithInitials}</p>
                  </td>
                  <td>{s.classLabel ?? "—"}</td>
                  <td className="font-mono text-xs">{s.nic ?? "—"}</td>
                  <td>{s.leftSchool ? <Pill tone="amber">Left</Pill> : <Pill tone="green">At school</Pill>}</td>
                </tr>
              ))}
              {students.hits.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-muted">
                    No students match.
                  </td>
                </tr>
              )}
            </Table>
            <div className="mt-4 flex items-center gap-2 text-sm">
              <span className="flex-1 text-xs text-muted">
                page {page} of {pages}
              </span>
              {page > 1 && <Link href={`?${qs(page - 1)}`} className={buttonClass("secondary")}>‹ Previous</Link>}
              {page < pages && <Link href={`?${qs(page + 1)}`} className={buttonClass("secondary")}>Next ›</Link>}
            </div>
          </Card>
        )}

        {q && can(user.role, "staff.view") && (
          <Card title={`Staff (${staff.length}${staff.length === 10 ? "+" : ""})`}>
            <Table head={["Staff no", "Name", "Type", "Service grade", "Status"]}>
              {staff.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono text-xs">{s.staffNo}</td>
                  <td>
                    <Link href={`/staff/${s.id}`} className="font-semibold text-navy hover:underline">
                      {s.fullName}
                    </Link>
                  </td>
                  <td>{s.type === "TEACHING" ? "Teaching" : "Non-teaching"}</td>
                  <td>{s.serviceGrade ?? "—"}</td>
                  <td>{s.exited ? <Pill tone="amber">Former</Pill> : <Pill tone="green">Serving</Pill>}</td>
                </tr>
              ))}
              {staff.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-muted">
                    No staff match.
                  </td>
                </tr>
              )}
            </Table>
          </Card>
        )}

        {subject && can(user.role, "staff.view") && (
          <Card title={`Teachers for “${subject}” (${teachers.length})`} subtitle="Qualified in the subject, or assigned to teach it">
            <Table head={["Staff no", "Name", "Why"]}>
              {teachers.map((t) => (
                <tr key={t.id}>
                  <td className="font-mono text-xs">{t.staffNo}</td>
                  <td>
                    <Link href={`/staff/${t.id}`} className="font-semibold text-navy hover:underline">
                      {t.fullName}
                    </Link>
                  </td>
                  <td className="text-sm">{t.via}</td>
                </tr>
              ))}
              {teachers.length === 0 && (
                <tr>
                  <td colSpan={3} className="text-muted">
                    No teachers found.
                  </td>
                </tr>
              )}
            </Table>
          </Card>
        )}

        {subject && (
          <Card title={`Students with an A in “${subject}” (${aStudents.length}${aStudents.length === 200 ? "+" : ""})`} subtitle="From O/L, A/L and term-exam results; pick a year above to narrow it">
            <Table head={["Year", "Student", "Admission no", "Result"]}>
              {aStudents.map((s, i) => (
                <tr key={`${s.studentId}-${s.source}-${i}`}>
                  <td>{s.year}</td>
                  <td>
                    <Link href={`/students/${s.studentId}`} className="font-semibold text-navy hover:underline">
                      {s.studentName}
                    </Link>
                  </td>
                  <td className="font-mono text-xs">{s.admissionNo}</td>
                  <td>{s.source}</td>
                </tr>
              ))}
              {aStudents.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-muted">
                    No results.
                  </td>
                </tr>
              )}
            </Table>
          </Card>
        )}
      </PageBody>
    </>
  );
}
