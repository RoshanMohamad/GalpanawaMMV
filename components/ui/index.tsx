import type { ComponentProps, ReactNode } from "react";

/** Small UI kit matching the Figma components (Button, Card, Pill, StatCard, Field). */

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "accent" | "danger";

const VARIANT: Record<Variant, string> = {
  primary: "bg-navy text-white hover:bg-navy-dark",
  secondary: "bg-card text-ink border border-line hover:bg-page",
  accent: "bg-brand-green text-white hover:opacity-90",
  danger: "bg-card text-danger border border-danger hover:bg-danger-soft",
};

export function buttonClass(variant: Variant = "primary", extra?: string) {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
    VARIANT[variant],
    extra,
  );
}

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("rounded-xl border border-line bg-card p-5", className)}>
      {(title || actions) && (
        <header className="mb-4 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            {title && <h2 className="text-base font-semibold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

type Tone = "green" | "red" | "amber" | "navy" | "muted";
const TONE: Record<Tone, string> = {
  green: "bg-ok-soft text-brand-green",
  red: "bg-danger-soft text-danger",
  amber: "bg-warn-soft text-warn",
  navy: "bg-sky-soft text-navy",
  muted: "bg-page text-muted",
};

export function Pill({ tone = "muted", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold", TONE[tone])}>
      {children}
    </span>
  );
}

export function StatCard({ title, value, note, tone }: { title: string; value: ReactNode; note?: ReactNode; tone?: Tone }) {
  return (
    <div className="rounded-xl border border-line bg-card p-4">
      <div className="mb-3 h-1 w-8 rounded-full bg-brand-green" />
      <p className="text-xs font-medium text-muted">{title}</p>
      <p className={cx("mt-1 text-2xl font-bold", tone === "red" ? "text-danger" : tone === "green" ? "text-brand-green" : "")}>
        {value}
      </p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

export function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string[];
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-xs font-medium">
        {label}
      </label>
      {children}
      {hint && !error?.length && <p className="text-[11px] text-muted">{hint}</p>}
      {error?.map((e) => (
        <p key={e} className="text-[11px] font-medium text-danger">
          {e}
        </p>
      ))}
    </div>
  );
}

export const inputClass =
  "w-full rounded-lg border border-line bg-card px-3 py-2.5 text-sm placeholder:text-muted disabled:bg-page aria-invalid:border-danger";

export function Alert({ tone = "red", children }: { tone?: "red" | "green" | "amber"; children: ReactNode }) {
  const cls = tone === "green" ? "bg-ok-soft text-brand-green" : tone === "amber" ? "bg-warn-soft text-warn" : "bg-danger-soft text-danger";
  return (
    <p role={tone === "red" ? "alert" : "status"} className={cx("rounded-lg px-3 py-2 text-sm font-medium", cls)}>
      {children}
    </p>
  );
}

/** Simple table shell with the navy header row used across the designs. */
export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-card">
      <table className="w-full text-left text-sm">
        <thead className="bg-navy text-xs text-white">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-3 py-2.5 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:nth-child(even)]:bg-page [&>tr>td]:px-3 [&>tr>td]:py-2.5">{children}</tbody>
      </table>
    </div>
  );
}
