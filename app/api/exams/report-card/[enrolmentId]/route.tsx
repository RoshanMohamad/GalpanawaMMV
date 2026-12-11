import { renderToBuffer } from "@react-pdf/renderer";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { loadClassTerm } from "@/lib/exams/sheet";
import { ReportCardPdf } from "@/lib/reports/pdf/ReportCard";

export async function GET(_req: Request, ctx: RouteContext<"/api/exams/report-card/[enrolmentId]">) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "marks.enter")) return new Response("Forbidden", { status: 403 });
  const { enrolmentId } = await ctx.params;
  const enrolment = await db.enrolment.findUnique({ where: { id: enrolmentId }, select: { classId: true } });
  if (!enrolment) return new Response("Not found", { status: 404 });
  const [t1, t2, t3] = await Promise.all([1, 2, 3].map((n) => loadClassTerm({ user, classId: enrolment.classId, termNumber: n })));
  const terms = { ...(t1 ? { 1: t1 } : {}), ...(t2 ? { 2: t2 } : {}), ...(t3 ? { 3: t3 } : {}) };
  const base = t1 ?? t2 ?? t3;
  if (!base || !base.students.some((s) => s.enrolmentId === enrolmentId)) return new Response("Not found", { status: 404 });
  const pdf = await renderToBuffer(<ReportCardPdf terms={terms} enrolmentId={enrolmentId} />);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="report-card.pdf"', "Cache-Control": "no-store" } });
}
