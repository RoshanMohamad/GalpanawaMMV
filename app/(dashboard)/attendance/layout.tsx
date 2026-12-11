import { Suspense } from "react";
import { Topbar } from "@/components/shell/Topbar";
import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { AttendanceNav } from "./AttendanceNav";

/** Figma 06, 12, 13. Tabs depend on role: Class Teachers get the register, reports and their own leave. */
export default function AttendanceLayout({ children }: LayoutProps<"/attendance">) {
  return (
    <>
      <Topbar title="Attendance" subtitle="Class registers, attendance reports, staff arrival and leave" />
      <div className="flex flex-col gap-5 p-4 sm:p-8">
        <Suspense fallback={<div className="h-10" />}>
          <Tabs />
        </Suspense>
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </div>
    </>
  );
}

async function Tabs() {
  const user = await getCurrentUser();
  const tabs = [
    { href: "/attendance", label: "Class register" },
    { href: "/attendance/reports", label: "Reports" },
    ...(user && can(user.role, "staffAttendance.enter") ? [{ href: "/attendance/staff", label: "Staff arrival" }] : []),
    { href: "/attendance/leave", label: "Leave" },
  ];
  return <AttendanceNav tabs={tabs} />;
}
