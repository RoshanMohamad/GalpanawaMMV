import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { loadTimetablePrint, safeFilename } from "@/lib/timetable/print";
import { MasterPdf, TimetablePdf } from "@/lib/reports/pdf/Timetable";

/** R-07, R-08, R-09: teacher, class and master timetable printouts. */
export async function GET(req: Request, ctx: RouteContext<"/api/timetable/[kind]/pdf">) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "timetable.view")) return new Response("Forbidden", { status: 403 });
  const { kind } = await ctx.params;
  const t = await loadTimetablePrint(kind, new URL(req.url).searchParams);
  if (!t) return new Response("Not found", { status: 404 });
  const buf =
    t.kind === "grid"
      ? await renderToBuffer(<TimetablePdf title={t.title} subtitle={t.subtitle} days={t.days} periods={t.periods} cells={t.cells} note={t.note} />)
      : await renderToBuffer(<MasterPdf subtitle={t.subtitle} rows={t.rows} days={t.days} periods={t.periods} />);
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${safeFilename(t.filename)}.pdf"`, "Cache-Control": "no-store" },
  });
}
