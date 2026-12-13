import type { Metadata } from "next";
import Link from "next/link";
import { Card, Pill, Table, buttonClass, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/domain/dates";
import { normalizeNic } from "@/lib/domain/nic";
import type { Prisma } from "@/lib/generated/prisma/client";

export const metadata: Metadata = { title: "Staff" };
const PAGE_SIZE = 25;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const user = await requireCapability("staff.view");
  const sp = await searchParams;
  const q = str(sp.q).trim();
  const type = str(sp.type);
  const includeExited = str(sp.exited) === "1";
  const page = Math.max(1, Number(str(sp.page)) || 1);

  const and: Prisma.StaffWhereInput[] = [{ deletedAt: null }];
  if (q) and.push({ OR: [{ fullName: { contains: q, mode: "insensitive" } }, { staffNo: { contains: q, mode: "insensitive" } }, { nicNormalized: { contains: normalizeNic(q) } }] });
  if (type === "TEACHING" || type === "NON_TEACHING") and.push({ type });
  if (!includeExited) and.push({ exitDate: null });
  const where: Prisma.StaffWhereInput = { AND: and };

  const [rows, total] = await Promise.all([
    db.staff.findMany({ where, orderBy: { fullName: "asc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.staff.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => new URLSearchParams({ ...(q ? { q } : {}), ...(type ? { type } : {}), ...(includeExited ? { exited: "1" } : {}), page: String(p) }).toString();

  return (
    <Card
      title="Staff"
      subtitle="Search by name, staff number or NIC"
      actions={
        <div className="flex gap-2">
          {can(user.role, "admin.import") && (
            <Link href="/staff/import" className={buttonClass("secondary")}>
              Excel import
            </Link>
          )}
          <Link href="/staff/new" className={buttonClass("primary")}>
            + Add staff
          </Link>
        </div>
      }
    >
      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-medium">
          Search
          <input name="q" defaultValue={q} className={inputClass} placeholder="Name, staff no or NIC" />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          Type
          <select name="type" defaultValue={type} className={inputClass}>
            <option value="">All</option>
            <option value="TEACHING">Teaching</option>
            <option value="NON_TEACHING">Non-teaching</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2.5 text-xs font-medium">
          <input type="checkbox" name="exited" value="1" defaultChecked={includeExited} /> Include former staff
        </label>
        <button className={buttonClass("secondary")}>Apply</button>
      </form>
      <Table head={["Staff no", "Name", "Type", "Service grade", "Joined school", "Status"]}>
        {rows.map((s) => (
          <tr key={s.id}>
            <td className="font-mono text-xs">{s.staffNo}</td>
            <td>
              <Link href={`/staff/${s.id}`} className="font-semibold text-navy hover:underline">
                {s.fullName}
              </Link>
            </td>
            <td>{s.type === "TEACHING" ? "Teaching" : "Non-teaching"}</td>
            <td>{s.serviceGrade ?? "—"}</td>
            <td>{formatDate(s.joinedSchoolDate)}</td>
            <td>{s.exitDate ? <Pill tone="amber">{EXIT[s.exitType ?? "TRANSFER"]} {formatDate(s.exitDate)}</Pill> : <Pill tone="green">Serving</Pill>}</td>
          </tr>
        ))}
        {rows.length === 0 && (
          <tr>
            <td colSpan={6} className="text-muted">
              No staff match.
            </td>
          </tr>
        )}
      </Table>
      <div className="mt-4 flex items-center gap-2 text-sm">
        <span className="flex-1 text-xs text-muted">
          {total.toLocaleString("en-GB")} staff · page {page} of {pages}
        </span>
        {page > 1 && <Link href={`?${qs(page - 1)}`} className={buttonClass("secondary")}>‹ Previous</Link>}
        {page < pages && <Link href={`?${qs(page + 1)}`} className={buttonClass("secondary")}>Next ›</Link>}
      </div>
    </Card>
  );
}

const EXIT = { TRANSFER: "Transferred", RETIREMENT: "Retired", RESIGNATION: "Resigned" } as const;
