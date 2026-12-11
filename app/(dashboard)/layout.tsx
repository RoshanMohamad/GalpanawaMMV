import { Suspense } from "react";
import { Sidebar } from "@/components/shell/Sidebar";
import { requireUser } from "@/lib/auth/current-user";
import { navFor, ROLE_LABEL } from "@/lib/auth/permissions";
import { logout } from "../(auth)/actions";

/**
 * Signed-in shell. The session read happens inside <Suspense> (required with Cache Components),
 * so the frame streams in and never blocks the static shell.
 */
export default function DashboardLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const roleLabel = user.role === "CLASS_TEACHER" ? ROLE_LABEL.CLASS_TEACHER : user.role === "PRINCIPAL" ? "Full access" : ROLE_LABEL.ADMIN_CLERK;
  return (
    <div className="flex min-h-screen">
      <Sidebar items={navFor(user.role)} userName={user.displayName} roleLabel={roleLabel} signOut={logout} />
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-screen">
      <div className="h-screen w-64 shrink-0 bg-navy" />
      <div className="flex-1 p-8 text-sm text-muted">Loading…</div>
    </div>
  );
}
