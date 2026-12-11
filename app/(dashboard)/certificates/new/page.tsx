import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/forms/ActionForm";
import { Card, Field, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { CERT_LABEL, CONDUCT_OPTIONS } from "@/lib/domain/certificates";
import { createCertificate } from "../actions";

export const metadata: Metadata = { title: "Draft a certificate" };
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function NewCertificatePage({ searchParams }: PageProps<"/certificates/new">) {
  await requireCapability("certificates.draft");
  const sp = await searchParams;
  const kind = str(sp.kind) === "CHARACTER" ? "CHARACTER" : "LEAVING";
  return (
    <div className="flex flex-col gap-5">
      <Card title="Draft a certificate" subtitle="The printed particulars are taken from the student record. The Principal signs it before it is valid.">
        <nav className="mb-4 flex gap-2 text-sm">
          {(["LEAVING", "CHARACTER"] as const).map((k) => (
            <Link key={k} href={`/certificates/new?kind=${k}`} className={`rounded-full border px-4 py-1.5 ${k === kind ? "border-navy bg-navy text-white" : "border-line hover:bg-page"}`}>
              {CERT_LABEL[k]}
            </Link>
          ))}
        </nav>
        <ActionForm action={createCertificate} submitLabel="Create draft">
          <input type="hidden" name="kind" value={kind} />
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Admission number" name="admissionNo" hint={kind === "LEAVING" ? "The student must have a date of leaving" : undefined}>
              <input name="admissionNo" required className={inputClass} />
            </Field>
            <Field label="Conduct and character" name="conduct">
              <select name="conduct" defaultValue="Good" className={inputClass}>
                {CONDUCT_OPTIONS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            {kind === "CHARACTER" && (
              <Field label="Purpose (optional)" name="purpose">
                <input name="purpose" maxLength={200} className={inputClass} />
              </Field>
            )}
          </div>
          <div className="mt-3">
            <Field label="Remarks (optional)" name="remarks" hint="Printed as an extra line on the certificate">
              <input name="remarks" maxLength={300} className={inputClass} />
            </Field>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
