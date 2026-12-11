import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { buildNationalTemplate } from "@/lib/reports/excel/nationalImport";

const KINDS = ["scholarship", "ol", "al"] as const;

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "nationalExams.edit")) return new Response("Forbidden", { status: 403 });
  const kind = KINDS.find((k) => k === new URL(req.url).searchParams.get("kind"));
  if (!kind) return new Response("Unknown exam", { status: 400 });
  const file = await buildNationalTemplate(kind);
  return new Response(new Uint8Array(file), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${kind}-results-template.xlsx"`, "Cache-Control": "no-store" } });
}
