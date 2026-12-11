"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavItem } from "@/lib/auth/permissions";
import { Icon } from "./icons";
import { cx } from "@/components/ui";

export function Sidebar({
  items,
  userName,
  roleLabel,
  signOut,
}: {
  items: NavItem[];
  userName: string;
  roleLabel: string;
  signOut: () => Promise<void>;
}) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <aside className="sticky top-0 flex h-screen w-64 shrink-0 flex-col bg-navy px-3 py-5 text-white">
      <div className="mb-4 flex items-center gap-3 px-2">
        <Image src="/brand/logo.png" alt="School crest" width={44} height={44} className="rounded-full bg-white" priority />
        <div className="leading-tight">
          <p className="font-bold">Galpanawa MMV</p>
          <p className="text-xs text-sky">School Management</p>
        </div>
      </div>

      <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {items.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cx(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
                active ? "bg-brand-green text-white" : "text-white/85 hover:bg-white/10",
              )}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-4 flex items-center gap-3 rounded-xl bg-navy-dark p-3">
        <div className="h-9 w-9 shrink-0 rounded-full bg-sky" aria-hidden="true" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold">{userName}</p>
          <p className="truncate text-xs text-sky">{roleLabel}</p>
        </div>
        <form action={signOut}>
          <button type="submit" className="rounded-md px-2 py-1 text-xs font-semibold text-sky hover:bg-white/10">
            Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}
