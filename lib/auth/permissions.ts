/**
 * Role-based access (R-32, CLAUDE.md §7). The single source of truth for "who can do what".
 * Server actions and route handlers MUST check these; hiding UI is not security.
 * Pure module: safe to import from server and client code (no secrets here).
 */

export type Role = "PRINCIPAL" | "ADMIN_CLERK" | "CLASS_TEACHER";

export const ROLE_LABEL: Record<Role, string> = {
  PRINCIPAL: "Principal",
  ADMIN_CLERK: "Admin Clerk",
  CLASS_TEACHER: "Class Teacher",
};

/**
 * Capabilities. "own" scope for Class Teachers (own class / own subjects) is enforced
 * by the module that owns the data, using `isScopedToOwnClass`.
 */
export const CAPABILITIES = {
  "records.view": ["PRINCIPAL", "ADMIN_CLERK", "CLASS_TEACHER"], // Class Teacher: own class(es) only
  "registry.edit": ["PRINCIPAL", "ADMIN_CLERK"],
  "attendance.mark": ["PRINCIPAL", "ADMIN_CLERK", "CLASS_TEACHER"], // Class Teacher: own class
  "marks.enter": ["PRINCIPAL", "ADMIN_CLERK", "CLASS_TEACHER"], // Class Teacher: own class / subjects
  "marks.lock": ["PRINCIPAL"],
  "staffAttendance.enter": ["PRINCIPAL", "ADMIN_CLERK"],
  "leave.approve": ["PRINCIPAL"],
  "leave.request": ["PRINCIPAL", "ADMIN_CLERK", "CLASS_TEACHER"], // own request
  "nationalExams.edit": ["PRINCIPAL", "ADMIN_CLERK"],
  "nationalExams.view": ["PRINCIPAL", "ADMIN_CLERK", "CLASS_TEACHER"],
  "timetable.edit": ["PRINCIPAL", "ADMIN_CLERK"],
  "timetable.view": ["PRINCIPAL", "ADMIN_CLERK", "CLASS_TEACHER"],
  "activities.edit": ["PRINCIPAL", "ADMIN_CLERK", "CLASS_TEACHER"], // Class Teacher: own class students only
  "certificates.draft": ["PRINCIPAL", "ADMIN_CLERK"],
  "certificates.sign": ["PRINCIPAL"],
  "staff.view": ["PRINCIPAL", "ADMIN_CLERK"],
  "admin.users": ["PRINCIPAL"],
  "admin.settings": ["PRINCIPAL"],
  "admin.backups": ["PRINCIPAL"],
  "admin.audit": ["PRINCIPAL"],
  "admin.import": ["PRINCIPAL", "ADMIN_CLERK"],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(role: Role, capability: Capability): boolean {
  return (CAPABILITIES[capability] as readonly Role[]).includes(role);
}

/** Class Teachers only see and change their own class / subjects. */
export function isScopedToOwnClass(role: Role): boolean {
  return role === "CLASS_TEACHER";
}

export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  capability: Capability;
};

export type NavIcon =
  | "dashboard"
  | "students"
  | "staff"
  | "attendance"
  | "exams"
  | "national"
  | "timetable"
  | "activities"
  | "certificates"
  | "search"
  | "reports"
  | "settings";

/** Sidebar order matches the Figma design. Items a role cannot use are not shown. */
export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/", label: "Dashboard", icon: "dashboard", capability: "records.view" },
  { href: "/students", label: "Students", icon: "students", capability: "records.view" },
  { href: "/staff", label: "Staff", icon: "staff", capability: "staff.view" },
  { href: "/attendance", label: "Attendance", icon: "attendance", capability: "attendance.mark" },
  { href: "/exams", label: "Term Exams", icon: "exams", capability: "marks.enter" },
  { href: "/national-exams", label: "National Exams", icon: "national", capability: "nationalExams.view" },
  { href: "/timetable", label: "Timetable", icon: "timetable", capability: "timetable.view" },
  { href: "/activities", label: "Activities", icon: "activities", capability: "records.view" },
  { href: "/certificates", label: "Certificates", icon: "certificates", capability: "certificates.draft" },
  { href: "/search", label: "Search", icon: "search", capability: "records.view" },
  { href: "/reports", label: "Reports", icon: "reports", capability: "records.view" },
  { href: "/settings", label: "Settings", icon: "settings", capability: "admin.settings" },
];

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => can(role, item.capability));
}
