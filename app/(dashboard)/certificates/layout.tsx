import { Suspense } from "react";
import { Topbar } from "@/components/shell/Topbar";

export default function CertificatesLayout({ children }: LayoutProps<"/certificates">) {
  return (
    <>
      <Topbar title="Certificates" subtitle="Leaving and Character certificates with serial numbers" />
      <div className="p-4 sm:p-8">
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
      </div>
    </>
  );
}
