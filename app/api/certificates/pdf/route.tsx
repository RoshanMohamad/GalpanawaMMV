import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import type { CertificateData } from "@/lib/domain/certificates";
import { CertificatePdf } from "@/lib/reports/pdf/Certificate";

/** Printout of one certificate, built from the particulars stored when it was drafted. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !can(user.role, "certificates.draft")) return new Response("Forbidden", { status: 403 });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const c = await db.certificate.findUnique({ where: { id } });
  if (!c) return new Response("Not found", { status: 404 });
  const pdf = await renderToBuffer(<CertificatePdf kind={c.kind} serialNo={c.serialNo} data={c.data as unknown as CertificateData} signed={c.status === "SIGNED"} issuedDate={c.issuedDate} />);
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${c.serialNo}.pdf"`, "Cache-Control": "no-store" } });
}
