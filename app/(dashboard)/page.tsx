import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, Topbar } from "@/components/shell/Topbar";
import { Alert, Card, Pill, StatCard, Table, buttonClass } from "@/components/ui";
import { requireUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { classScope } from "@/lib/registry/scope";
import { formatDate, formatLongDate, greeting } from "@/lib/domain/dates";
import { latestExamSummary, staffAwayToday, todayAttendance, waitingCertificates } from "@/lib/dashboard/queries";
import { loadTrends } from "@/lib/national/queries";

export const metadata: Metadata = { title: "Dashboard" };

/** R-38: Figma 02 / 31. Today's attendance, staff on leave, tasks that need someone, latest exam results. */
export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const now = new Date();
  const { denied } = await searchParams;
  const year = await db.academicYear.findFirst({ where: { isCurrent: true } });
  const principal = user.role === "PRINCIPAL";
  const office = user.role !== "CLASS_TEACHER";

  const [students, staff, att, leave, exam, waiting, trends] = await Promise.all([
    year ? db.enrolment.count({ where: { academicYearId: year.id, status: "ACTIVE", class: classScope(user) } }) : 0,
    db.staff.count({ where: { deletedAt: null, exitDate: null } }),
    todayAttendance(user),
    office ? staffAwayToday() : null,
    latestExamSummary(user),
    principal ? waitingCertificates() : 0,
    office && can(user.role, "nationalExams.view") ? loadTrends(user) : null,
  ]);
  const nat = trends?.rows.at(-1) ?? null;

  const tasks: { text: string; href: string; tone: "amber" | "red" }[] = [];
  if (att.schoolDay && att.unmarked.length > 0) tasks.push({ text: `${att.unmarked.length} class register${att.unmarked.length === 1 ? "" : "s"} not marked today${att.unmarked.length <= 4 ? `: ${att.unmarked.join(", ")}` : ""}`, href: "/attendance", tone: "amber" });
  if (principal && leave && leave.pending > 0) tasks.push({ text: `${leave.pending} leave request${leave.pending === 1 ? "" : "s"} waiting for approval`, href: "/attendance/leave", tone: "amber" });
  if (principal && waiting > 0) tasks.push({ text: `${waiting} certificate${waiting === 1 ? "" : "s"} waiting for your signature`, href: "/certificates?status=WAITING_SIGN_OFF", tone: "amber" });
  if (principal) {
    const [backup, scaleCount] = await Promise.all([db.appSetting.findUnique({ where: { key: "backup.last" } }), db.gradeScale.count()]);
    const at = backup && typeof backup.value === "object" && backup.value && "at" in backup.value ? new Date(String((backup.value as { at: string }).at)) : null;
    if (!at || now.getTime() - at.getTime() > 26 * 3600_000) tasks.push({ text: at ? `The last backup was on ${formatDate(at)}. Check the nightly backup.` : "No backup has been recorded yet.", href: "/settings/system", tone: "red" });
    if (!scaleCount) tasks.push({ text: "Grade bands are not set.", href: "/settings/grade-bands", tone: "red" });
  }

  return (
    <>
      <Topbar title={`${greeting(now)}, ${principal ? "Principal" : user.displayName}`} subtitle={`${formatLongDate(now)} · Academic Year ${year?.year ?? "not set"}`} />
      <PageBody>
        {denied && <Alert tone="amber">You do not have access to that page, so you were brought back to the dashboard.</Alert>}

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard
            title="Attendance today"
            value={!att.schoolDay ? "No school" : att.percent == null ? "—" : `${att.percent}%`}
            note={!att.schoolDay ? "Weekend or holiday" : `${att.submitted} of ${att.classes} registers in · ${att.absent} absent, ${att.late} late`}
            tone={!att.schoolDay || att.percent == null ? "muted" : att.percent < 90 ? "amber" : "green"}
          />
          <StatCard title={`${office ? "Students enrolled" : "Students in your class"} · ${year?.year ?? "—"}`} value={students.toLocaleString("en-GB")} note="Active enrolments this year" />
          {office ? <StatCard title="Staff on leave today" value={leave?.away.length ?? 0} note={`${staff} staff serving`} tone={leave && leave.away.length ? "amber" : "muted"} /> : <StatCard title="Staff serving" value={staff} />}
          <StatCard title="Needs attention" value={tasks.length} note={tasks.length ? "See the list below" : "Nothing outstanding"} tone={tasks.length ? "amber" : "green"} />
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Needs attention" subtitle="Things waiting for someone to act">
            {tasks.length === 0 ? (
              <p className="text-sm text-muted">All clear.</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {tasks.map((t) => (
                  <li key={t.text} className="flex items-center gap-3 py-2.5">
                    <Pill tone={t.tone}>{t.tone === "red" ? "Important" : "To do"}</Pill>
                    <span className="flex-1">{t.text}</span>
                    <Link href={t.href} className="text-navy hover:underline">
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {office && (
            <Card title="Staff on leave today" actions={<Link href="/attendance/leave" className="text-xs text-navy hover:underline">All leave</Link>}>
              {leave && leave.away.length > 0 ? (
                <ul className="divide-y divide-line text-sm">
                  {leave.away.map((l, i) => (
                    <li key={i} className="flex justify-between py-2">
                      <span>{l.name}</span>
                      <span className="text-muted">
                        {l.type}
                        {l.half && " (half day)"}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Nobody is on approved leave today.</p>
              )}
              {leave && leave.away.length > 0 && (
                <p className="mt-3 text-xs">
                  <Link href="/timetable/relief" className="text-navy hover:underline">
                    Arrange relief
                  </Link>
                </p>
              )}
            </Card>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title={exam ? `Latest term results: Term ${exam.term}, ${exam.year}` : "Latest term results"} subtitle={exam ? `Pass mark ${exam.passMark} and above` : undefined}>
            {!exam ? (
              <p className="text-sm text-muted">No term marks have been entered yet.</p>
            ) : (
              <>
                <div className="mb-4 grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-lg bg-page py-2">
                    <p className="text-xl font-bold">{exam.average ?? "—"}</p>
                    <p className="text-xs text-muted">Average mark</p>
                  </div>
                  <div className="rounded-lg bg-page py-2">
                    <p className="text-xl font-bold">{exam.passRate == null ? "—" : `${exam.passRate}%`}</p>
                    <p className="text-xs text-muted">Marks at or above pass</p>
                  </div>
                  <div className="rounded-lg bg-page py-2">
                    <p className="text-xl font-bold">{exam.classes}</p>
                    <p className="text-xs text-muted">Classes</p>
                  </div>
                </div>
                <Table head={["", "Class", "Average", "Pass rate"]}>
                  {exam.best.map((c) => (
                    <tr key={`b${c.label}`}>
                      <td>
                        <Pill tone="green">Highest</Pill>
                      </td>
                      <td className="font-semibold">{c.label}</td>
                      <td>{c.average}</td>
                      <td>{c.passRate}%</td>
                    </tr>
                  ))}
                  {exam.weakest.map((c) => (
                    <tr key={`w${c.label}`}>
                      <td>
                        <Pill tone="amber">Lowest</Pill>
                      </td>
                      <td className="font-semibold">{c.label}</td>
                      <td>{c.average}</td>
                      <td>{c.passRate}%</td>
                    </tr>
                  ))}
                </Table>
              </>
            )}
          </Card>

          {nat && (
            <Card title={`National exams: latest year ${nat.year}`} actions={<Link href="/national-exams/trends" className="text-xs text-navy hover:underline">Trends</Link>}>
              <ul className="divide-y divide-line text-sm">
                <li className="flex justify-between py-2">
                  <span>Grade 5 Scholarship passed</span>
                  <b>{nat.scholarship.candidates ? `${nat.scholarship.passed} of ${nat.scholarship.candidates} (${nat.scholarship.passPercent ?? "—"}%)` : "—"}</b>
                </li>
                <li className="flex justify-between py-2">
                  <span>O/L qualified for A/L</span>
                  <b>{nat.ol.candidates ? `${nat.ol.qualified} of ${nat.ol.candidates} (${nat.ol.percent ?? "—"}%)` : "—"}</b>
                </li>
                <li className="flex justify-between py-2">
                  <span>A/L university eligible</span>
                  <b>{nat.al.candidates ? `${nat.al.eligible} of ${nat.al.candidates} (${nat.al.percent ?? "—"}%)` : "—"}</b>
                </li>
              </ul>
            </Card>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/attendance" className={buttonClass("primary")}>
            Mark attendance
          </Link>
          <Link href="/search" className={buttonClass("secondary")}>
            Search records
          </Link>
          {principal && (
            <Link href="/settings/system" className={buttonClass("secondary")}>
              System health
            </Link>
          )}
        </div>
      </PageBody>
    </>
  );
}
