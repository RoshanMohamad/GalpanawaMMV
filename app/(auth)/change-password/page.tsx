import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/current-user";
import { ChangePasswordForm } from "./ChangePasswordForm";

export const metadata: Metadata = { title: "Change password" };

export default function ChangePasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-card p-8 shadow-sm">
        <h1 className="text-2xl font-bold">Choose a new password</h1>
        <Suspense fallback={<p className="mt-2 text-sm text-muted">Loading…</p>}>
          <Intro />
        </Suspense>
        <ChangePasswordForm />
      </div>
    </main>
  );
}

async function Intro() {
  const user = await requireUser({ allowPasswordChange: true });
  return (
    <p className="mb-6 mt-1 text-sm text-muted">
      {user.mustChangePassword
        ? `Welcome, ${user.displayName}. You are using a temporary password — set your own before continuing.`
        : `Signed in as ${user.username}.`}{" "}
      Use at least 10 characters with a letter and a number.
    </p>
  );
}
