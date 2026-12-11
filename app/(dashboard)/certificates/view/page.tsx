import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, Pill, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { CERT_LABEL, CONDUCT_OPTIONS, certificateParagraphs, type CertificateData } from "@/lib/domain/certificates";
import { formatDate } from "@/lib/domain/dates";
import { deleteCertificate, signCertificate, submitCertificate, updateCertificate, withdrawCertificate } from "../actions";
import { STATUS } from "../status";

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export const metadata: Metadata = { title: "Certificate" };

export default async function CertificatePage({ searchParams }: PageProps<"/certificates/view">) {
  const user = await requireCapability("certificates.draft");
  const id = str((await searchParams).id);
  const c = await db.certificate.findUnique({ where: { id }, include: { student: true } });
  if (!c) notFound();
  const data = c.data as unknown as CertificateData;
  const [issuer, drafter] = await Promise.all([c.issuedById ? db.user.findUnique({ where: { id: c.issuedById }, select: { displayName: true } }) : null, db.user.findUnique({ where: { id: c.draftedById }, select: { displayName: true } })]);
  const signer = can(user.role, "certificates.sign");
  const editable = c.status === "DRAFT";

  return (
    <div className="flex flex-col gap-5">
      <Card
        title={`${CERT_LABEL[c.kind]} ${c.serialNo}`}
        subtitle={`${c.student.fullName} · ${c.student.admissionNo} · drafted by ${drafter?.displayName ?? "—"}${c.status === "SIGNED" ? ` · signed by ${issuer?.displayName ?? "—"} on ${formatDate(c.issuedDate)}` : ""}`}
        actions={<Pill tone={STATUS[c.status][1]}>{STATUS[c.status][0]}</Pill>}
      >
        <div className="mb-4 flex flex-col gap-3 rounded-lg border border-line bg-page p-5 text-sm leading-relaxed">
          {certificateParagraphs(c.kind, data).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a href={`/api/certificates/pdf?id=${c.id}`} target="_blank" className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold hover:bg-page">
            Print / PDF {c.status !== "SIGNED" && "(draft copy)"}
          </a>
          {c.status === "DRAFT" && (
            <ActionForm action={submitCertificate} submitLabel="Send for Principal's sign-off">
              <input type="hidden" name="id" value={c.id} />
            </ActionForm>
          )}
          {c.status === "WAITING_SIGN_OFF" && (
            <ActionForm action={withdrawCertificate} submitLabel="Return to draft" variant="secondary">
              <input type="hidden" name="id" value={c.id} />
            </ActionForm>
          )}
          {signer && c.status !== "SIGNED" && (
            <ActionForm action={signCertificate} submitLabel="Sign and issue" variant="accent" confirm="Sign and issue this certificate? It cannot be changed afterwards.">
              <input type="hidden" name="id" value={c.id} />
            </ActionForm>
          )}
          {c.status !== "SIGNED" && (
            <ActionForm action={deleteCertificate} submitLabel="Delete" variant="danger" confirm="Delete this certificate? Its serial number will not be reused.">
              <input type="hidden" name="id" value={c.id} />
            </ActionForm>
          )}
          <Link href="/certificates" className="text-sm text-navy hover:underline">
            Back to the list
          </Link>
        </div>
      </Card>

      {editable && (
        <Card title="Edit and refresh" subtitle="Saving also refreshes the particulars from the current student record">
          <ActionForm action={updateCertificate} submitLabel="Save draft">
            <input type="hidden" name="id" value={c.id} />
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Conduct and character" name="conduct">
                <select name="conduct" defaultValue={data.conduct} className={inputClass}>
                  {CONDUCT_OPTIONS.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              </Field>
              {c.kind === "CHARACTER" && (
                <Field label="Purpose" name="purpose">
                  <input name="purpose" defaultValue={data.purpose ?? ""} maxLength={200} className={inputClass} />
                </Field>
              )}
              <Field label="Remarks" name="remarks">
                <input name="remarks" defaultValue={data.remarks ?? ""} maxLength={300} className={inputClass} />
              </Field>
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
