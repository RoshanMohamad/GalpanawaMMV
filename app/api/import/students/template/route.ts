import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { buildStudentTemplate } from "@/lib/reports/excel/studentImport";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "admin.import")) return new Response("Forbidden", { status: 403 });
  const file = await buildStudentTemplate();
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="student-import-template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
