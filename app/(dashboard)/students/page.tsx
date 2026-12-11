import type { Metadata } from "next";
import Link from "next/link";
import { Card, Pill, Table, buttonClass, inputClass } from "@/components/ui";
import { requireCapability } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/domain/dates";
import { normalizeNic } from "@/lib/domain/nic";
import { studentScope } from "@/lib/registry/scope";
import { currentYear, listClassOptions, listYears } from "@/lib/registry/queries";
import type { Prisma } from "@/lib/generated/prisma/client";

export const metadata: Metadata = { title: "Students" };

const PAGE_SIZE = 25;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function StudentsPage({ searchParams }: PageProps<"/students">) {
  const user = await requireCapability("records.view");
  const sp = await searchParams;
  const [years, cur] = await Promise.all([listYears(), currentYear()]);

  const q = str(sp.q).trim();
  const yearParam = str(sp.year) || String(cur?.year ?? "all");
  const year = yearParam === "all" ? null : Number(yearParam);
  const classId = str(sp.classId);
  const includeLeft = str(sp.left) === "1";
  const sort = str(sp.sort) === "admission" ? "admission" : "name";
  const page = Math.max(1, Number(str(sp.page)) || 1);

  const and: Prisma.StudentWhereInput[] = [{ deletedAt: null }, studentScope(user)];
  if (q) {
    and.push({
      OR: [
        { fullName: { contains: q, mode: "insensitive" } },
        { nameWithInitials: { contains: q, mode: "insensitive" } },
        { admissionNo: { contains: q, mode: "insensitive" } },
        { nicNormalized: { contains: normalizeNic(q) } },
      ],
    });
  }
  if (year) and.push({ enrolments: { some: { academicYear: { year }, ...(classId ? { classId } : {}) } } });
  else if (!includeLeft) and.push({ leavingDate: null });
  const where: Prisma.StudentWhereInput = { AND: and };

  const [rows, total, classes] = await Promise.all([
    db.student.findMany({
      where,
      orderBy: sort === "admission" ? { admissionNo: "asc" } : { fullName: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        enrolments: {
          where: year ? { academicYear: { year } } : {},
          orderBy: { academicYear: { year: "desc" } },
          take: 1,
          include: { class: { include: { grade: true } }, academicYear: true },
        },
      },
    }),
    db.student.count({ where }),
    listClassOptions(year ? { academicYear: { year } } : {}),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    params.set("year", yearParam);
    if (classId) params.set("classId", classId);
    if (includeLeft) params.set("left", "1");
    if (sort === "admission") params.set("sort", "admission");
    params.set("page", String(p));
    return params.toString();
  };

  return (
    <Card
      title="Students"
      subtitle={user.role === "CLASS_TEACHER" ? "Only students in your own class are shown" : "Search by name, admission number or NIC; filter by year and class"}
      actions={
        user.role !== "CLASS_TEACHER" && (
          <Link href="/students/new" className={buttonClass("primary")}>
            + Add student
          </Link>
        )
      }
    >
      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-medium">
          Search
          <input name="q" defaultValue={q} placeholder="Name, admission no or NIC" className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          Year
          <select name="year" defaultValue={yearParam} className={inputClass}>
            <option value="all">All years</option>
            {years.map((y) => (
              <option key={y.id} value={y.year}>
                {y.year}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          Class
          <select name="classId" defaultValue={classId} className={inputClass}>
            <option value="">Any class</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({c.year})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium">
          Sort
          <select name="sort" defaultValue={sort} className={inputClass}>
            <option value="name">Name</option>
            <option value="admission">Admission no</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2.5 text-xs font-medium">
          <input type="checkbox" name="left" value="1" defaultChecked={includeLeft} /> Include left (all years)
        </label>
        <button type="submit" className={buttonClass("secondary")}>
          Apply
        </button>
      </form>

      <Table head={["Admission no", "Name", "Class", "Gender", "Date of birth", "Status"]}>
        {rows.map((s) => {
          const e = s.enrolments[0];
          return (
            <tr key={s.id}>
              <td className="font-mono text-xs">{s.admissionNo}</td>
              <td>
                <Link href={`/students/${s.id}`} className="font-semibold text-navy hover:underline">
                  {s.fullName}
                </Link>
                <p className="text-xs text-muted">{s.nameWithInitials}</p>
              </td>
              <td>{e ? `${e.class.grade.level}-${e.class.name}${year ? "" : ` (${e.academicYear.year})`}` : "—"}</td>
              <td>{s.gender === "MALE" ? "Male" : "Female"}</td>
              <td>{formatDate(s.dob)}</td>
              <td>{s.leavingDate ? <Pill tone="amber">Left {formatDate(s.leavingDate)}</Pill> : <Pill tone="green">At school</Pill>}</td>
            </tr>
          );
        })}
        {rows.length === 0 && (
          <tr>
            <td colSpan={6} className="text-muted">
              No students match.
            </td>
          </tr>
        )}
      </Table>

      <div className="mt-4 flex items-center gap-2 text-sm">
        <span className="flex-1 text-xs text-muted">
          {total.toLocaleString("en-GB")} students · page {page} of {pages}
        </span>
        {page > 1 && (
          <Link href={`?${qs(page - 1)}`} className={buttonClass("secondary")}>
            ‹ Previous
          </Link>
        )}
        {page < pages && (
          <Link href={`?${qs(page + 1)}`} className={buttonClass("secondary")}>
            Next ›
          </Link>
        )}
      </div>
    </Card>
  );
}
