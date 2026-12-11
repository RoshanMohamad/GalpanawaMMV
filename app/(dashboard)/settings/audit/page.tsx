import type { Metadata } from "next";
import Link from "next/link";
import { Card, Table, buttonClass, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/domain/dates";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

/** Figma 27. Read-only, newest first, server-side pagination and filters. */
export default async function AuditPage({ searchParams }: PageProps<"/settings/audit">) {
  await requireCapability("admin.audit");
  const sp = await searchParams;
  const entity = typeof sp.entity === "string" && sp.entity ? sp.entity : undefined;
  const userId = typeof sp.user === "string" && sp.user ? sp.user : undefined;
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);

  const where = { ...(entity ? { entity } : {}), ...(userId ? { userId } : {}) };
  const [rows, total, entities, users] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { at: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { username: true } } },
    }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ["entity"], select: { entity: true }, orderBy: { entity: "asc" } }),
    db.user.findMany({ select: { id: true, username: true }, orderBy: { username: "asc" } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => new URLSearchParams({ ...(entity ? { entity } : {}), ...(userId ? { user: userId } : {}), page: String(p) }).toString();

  return (
    <Card title="Audit log" subtitle="Every change to settings, users, marks, results and personal data. Entries cannot be edited or deleted.">
      <form className="mb-4 flex flex-wrap items-end gap-3" method="get">
        <label className="flex flex-col gap-1 text-xs font-medium">
          Area
          <select name="entity" defaultValue={entity ?? ""} className={inputClass}>
            <option value="">All</option>
            {entities.map((e) => (
              <option key={e.entity} value={e.entity}>
                {e.entity}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          User
          <select name="user" defaultValue={userId ?? ""} className={inputClass}>
            <option value="">Anyone</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.username}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={buttonClass("secondary")}>
          Filter
        </button>
      </form>

      <Table head={["When", "User", "Action", "Area", "What changed"]}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="whitespace-nowrap text-xs text-muted">{formatDateTime(r.at)}</td>
            <td className="font-medium">{r.user?.username ?? "system"}</td>
            <td className="font-mono text-xs">{r.action}</td>
            <td className="text-xs">{r.entity}</td>
            <td>
              <details>
                <summary className="cursor-pointer text-sm">{r.summary ?? "—"}</summary>
                {(r.before != null || r.after != null) && (
                  <div className="mt-2 grid gap-2 md:grid-cols-2">
                    <pre className="overflow-x-auto rounded bg-danger-soft p-2 text-[11px]">Before: {JSON.stringify(r.before, null, 1)}</pre>
                    <pre className="overflow-x-auto rounded bg-ok-soft p-2 text-[11px]">After: {JSON.stringify(r.after, null, 1)}</pre>
                  </div>
                )}
              </details>
            </td>
          </tr>
        ))}
        {rows.length === 0 && (
          <tr>
            <td colSpan={5} className="text-muted">
              No entries.
            </td>
          </tr>
        )}
      </Table>

      <div className="mt-4 flex items-center gap-2 text-sm">
        <span className="flex-1 text-xs text-muted">
          {total.toLocaleString("en-GB")} entries · page {page} of {pages}
        </span>
        {page > 1 && (
          <Link href={`?${qs(page - 1)}`} className={buttonClass("secondary")}>
            ‹ Newer
          </Link>
        )}
        {page < pages && (
          <Link href={`?${qs(page + 1)}`} className={buttonClass("secondary")}>
            Older ›
          </Link>
        )}
      </div>
    </Card>
  );
}
