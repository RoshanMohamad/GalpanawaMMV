import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { searchIndexNumber, searchStaff, searchStudents } from "@/lib/search/queries";

/** Live suggestions for the top-bar search box (R-27). Same permission and own-class rules as the search page. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "records.view")) return Response.json({ items: [] }, { status: 401 });
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 80) ?? "";
  if (q.length < 2) return Response.json({ items: [] });

  const [students, staff, index] = await Promise.all([
    searchStudents(user, { q, limit: 6, includeLeft: true }),
    searchStaff(user, q, 4),
    searchIndexNumber(user, q, 3),
  ]);
  const items = [
    ...students.hits.map((s) => ({ href: `/students/${s.id}`, title: s.fullName, sub: `${s.admissionNo}${s.classLabel ? ` · ${s.classLabel}` : ""}${s.leftSchool ? " · left" : ""}`, kind: "Student" })),
    ...staff.map((s) => ({ href: `/staff/${s.id}`, title: s.fullName, sub: `${s.staffNo} · ${s.type === "TEACHING" ? "Teaching" : "Non-teaching"}`, kind: "Staff" })),
    ...index.map((r) => ({ href: `/students/${r.studentId}`, title: r.studentName, sub: `${r.kind} ${r.year} · index ${r.indexNo}`, kind: "Exam" })),
  ];
  return Response.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
