import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { loadClassPeriod } from "@/lib/attendance/queries";
import { resolvePeriod } from "@/lib/attendance/period";
import { db } from "@/lib/db";
import { buildAttendanceXlsx } from "@/lib/reports/excel/attendance";
import { AttendanceReportPdf } from "@/lib/reports/pdf/AttendanceReport";

export async function GET(req: Request, ctx: RouteContext<"/api/attendance/[classId]/report">) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "attendance.mark")) return new Response("Forbidden", { status: 403 });
  const { classId } = await ctx.params;
  const url = new URL(req.url);
  const cls = await db.class.findFirst({ where: { id: classId, deletedAt: null }, include: { academicYear: true } });
  if (!cls) return new Response("Not found", { status: 404 });
  const period = await resolvePeriod(cls.academicYear.year, url.searchParams.get("period") ?? "year");
  const data = await loadClassPeriod(user, classId, period.from, period.to);
  if (!data) return new Response("Not found", { status: 404 });
  const name = `attendance-${data.cls.label}-${period.value || cls.academicYear.year}`;
  if (url.searchParams.get("format") === "xlsx") {
    const file = await buildAttendanceXlsx(data, period.label);
    return new Response(new Uint8Array(file), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"`, "Cache-Control": "no-store" } });
  }
  const pdf = await renderToBuffer(<AttendanceReportPdf data={data} label={period.label} />);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}.pdf"`, "Cache-Control": "no-store" } });
}
