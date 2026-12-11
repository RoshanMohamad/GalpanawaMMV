import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, Topbar } from "@/components/shell/Topbar";
import { Alert, Card, Pill, StatCard, buttonClass } from "@/components/ui";
import { requireUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { formatLongDate, greeting } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Dashboard" };

/**
 * Figma 02 / 31. Phase 0 shows real counts and setup tasks; the attendance, leave and exam
 * widgets arrive with their modules (Phases 3–5).
 */
export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const now = new Date();
  const { denied } = await searchParams;

  const year = await db.academicYear.findFirst({ where: { isCurrent: true } });
  const [students, staff, users, settingsDone] = await Promise.all([
    year ? db.enrolment.count({ where: { academicYearId: year.id, status: "ACTIVE" } }) : 0,
    db.staff.count({ where: { deletedAt: null, exitDate: null } }),
    db.user.count({ where: { isActive: true } }),
    db.gradeScale.count(),
  ]);

  const title = `${greeting(now)}, ${user.role === "PRINCIPAL" ? "Principal" : user.displayName}`;
  const subtitle = `${formatLongDate(now)} · Academic Year ${year?.year ?? "not set"}`;

  return (
    <>
      <Topbar title={title} subtitle={subtitle} />
      <PageBody>
        {denied && <Alert tone="amber">You do not have access to that page, so you were brought back to the dashboard.</Alert>}

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard title={`Students enrolled · ${year?.year ?? "—"}`} value={students.toLocaleString("en-GB")} note="Active enrolments this year" />
          <StatCard title="Staff serving" value={staff} note="Teaching and non-teaching" />
          <StatCard title="Active user accounts" value={users} note="Principal, clerks and class teachers" />
          <StatCard title="Grade scale" value={settingsDone ? "Set" : "Missing"} tone={settingsDone ? "green" : "red"} note="Settings › Grade bands" />
        </div>

        <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
          <Card title="Build progress" subtitle="Modules arrive in the order agreed in the project plan">
            <ul className="divide-y divide-line text-sm">
              {PHASES.map((p) => (
                <li key={p.name} className="flex items-center gap-3 py-2.5">
                  <span className="w-20 shrink-0 text-xs font-semibold text-muted">Phase {p.n}</span>
                  <span className="flex-1 font-medium">{p.name}</span>
                  <Pill tone={p.done ? "green" : p.n === 1 ? "amber" : "muted"}>{p.done ? "Ready" : p.n === 1 ? "Next" : "Planned"}</Pill>
                </li>
              ))}
            </ul>
          </Card>

          {can(user.role, "admin.settings") ? (
            <Card title="Before real data arrives" subtitle="Principal checklist">
              <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
                <li>Confirm grade bands, periods and the O/L rule in Settings.</li>
                <li>Create accounts for the Admin Clerk and class teachers.</li>
                <li>Check the audit log shows your changes.</li>
              </ol>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/settings" className={buttonClass("primary")}>
                  Open settings
                </Link>
                <Link href="/settings/users" className={buttonClass("secondary")}>
                  Manage users
                </Link>
              </div>
            </Card>
          ) : (
            <Card title="Welcome" subtitle="Your modules will appear here as they are released">
              <p className="text-sm text-muted">Attendance marking and marks entry are coming next.</p>
            </Card>
          )}
        </div>
      </PageBody>
    </>
  );
}

const PHASES = [
  { n: 0, name: "Foundation: sign-in, roles, settings, audit log", done: true },
  { n: 1, name: "Registry: students, guardians, staff, promotions, Excel import", done: false },
  { n: 2, name: "Search", done: false },
  { n: 3, name: "Term exams: marks, ranks, grade distribution", done: false },
  { n: 4, name: "Attendance: students, staff, leave", done: false },
  { n: 5, name: "Timetable and relief", done: false },
  { n: 6, name: "National exams", done: false },
  { n: 7, name: "Activities and certificates", done: false },
  { n: 8, name: "Exports, dashboard, backups, handover", done: false },
];
