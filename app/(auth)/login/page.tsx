import type { Metadata } from "next";
import Image from "next/image";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

/** Figma 01 · Login. Static page; the form posts to a server action. */
export default function LoginPage() {
  return (
    <main className="grid min-h-screen md:grid-cols-[640px_1fr]">
      <section className="flex flex-col items-center justify-center gap-5 bg-navy px-8 py-12 text-center text-white">
        <Image
          src="/brand/logo.png"
          alt="NK/Galpanawa Muslim Maha Vidyalaya crest"
          width={220}
          height={220}
          priority
          className="h-32 w-32 rounded-full bg-white p-2 md:h-[220px] md:w-[220px]"
        />
        <h1 className="text-2xl font-bold md:text-3xl">NK/Galpanawa Muslim Maha Vidyalaya</h1>
        <p className="text-sm text-sky">Galpanawa · “Respect Others”</p>
        <div className="h-1 w-16 rounded-full bg-brand-green" />
        <p className="text-sm leading-relaxed text-white/80">
          School Management System
          <br />
          Student &amp; staff records 2010 – 2040
        </p>
      </section>
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md rounded-2xl border border-line bg-card p-8 shadow-sm">
          <h2 className="text-2xl font-bold">Sign in</h2>
          <p className="mb-6 mt-1 text-sm text-muted">Use the username and password given by the school office.</p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
