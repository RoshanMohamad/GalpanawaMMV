import type { Metadata } from "next";
import Link from "next/link";
import { Card, Pill, StatCard, Table, buttonClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { CERT_LABEL } from "@/lib/domain/certificates";
import { formatDate } from "@/lib/domain/dates";
import { STATUS } from "./status";

export const metadata: Metadata = { title: "Certificates" };

/** R-31: Leaving and Character certificates. The Admin Clerk drafts, the Principal signs. */
export default async function CertificatesPage({ searchParams }: PageProps<"/certificates">) {
  const user = await requireCapability("certificates.draft");
  const sp = await searchParams;
  const status = ["DRAFT", "WAITING_SIGN_OFF", "SIGNED"].find((s) => s === sp.status);
  const [rows, counts] = await Promise.all([
    db.certificate.findMany({ where: status ? { status: status as keyof typeof STATUS } : {}, include: { student: true }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.certificate.groupBy({ by: ["status"], _count: true }),
  ]);
  const n = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const signer = can(user.role, "certificates.sign");

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard title="Drafts" value={n("DRAFT")} />
        <StatCard title="Waiting for sign-off" value={n("WAITING_SIGN_OFF")} tone={n("WAITING_SIGN_OFF") ? "amber" : "muted"} note={signer ? "Open one to sign" : "With the Principal"} />
        <StatCard title="Issued" value={n("SIGNED")} tone="green" />
        <div className="flex items-center">
          <Link href="/certificates/new" className={buttonClass("primary", "w-full justify-center")}>
            Draft a certificate
          </Link>
        </div>
      </div>
      <Card title="Certificates" subtitle="Serial numbers are issued when a draft is created and are never reused">
        <nav className="mb-3 flex flex-wrap gap-2 text-sm">
          {[["", "All"], ["DRAFT", "Drafts"], ["WAITING_SIGN_OFF", "Waiting for sign-off"], ["SIGNED", "Issued"]].map(([v, l]) => (
            <Link key={v} href={v ? `/certificates?status=${v}` : "/certificates"} className={`rounded-full border px-3 py-1 ${(status ?? "") === v ? "border-navy bg-navy text-white" : "border-line hover:bg-page"}`}>
              {l}
            </Link>
          ))}
        </nav>
        <Table head={["Serial no", "Certificate", "Student", "Status", "Issued", ""]}>
          {rows.map((c) => (
            <tr key={c.id}>
              <td className="font-mono text-xs font-semibold">{c.serialNo}</td>
              <td>{CERT_LABEL[c.kind]}</td>
              <td>
                {c.student.fullName} <span className="font-mono text-[11px] text-muted">{c.student.admissionNo}</span>
              </td>
              <td>
                <Pill tone={STATUS[c.status][1]}>{STATUS[c.status][0]}</Pill>
              </td>
              <td>{formatDate(c.issuedDate)}</td>
              <td>
                <Link href={`/certificates/view?id=${c.id}`} className="text-navy hover:underline">
                  Open
                </Link>
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="text-muted">
                No certificates yet.
              </td>
            </tr>
          )}
        </Table>
      </Card>
    </div>
  );
}
