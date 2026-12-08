import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { Table, Td } from "@/components/admin/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { LinkButton, buttonClass } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { Input, Select } from "@/components/ui/field";
import { formatDate, formatRelative } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";
import { listStudents } from "@/server/services/admin-users";

export const metadata: Metadata = { title: "Students" };

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; status?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const status = sp.status === "ACTIVE" || sp.status === "BLOCKED" ? sp.status : undefined;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const { rows, total, pageSize } = await listStudents({ q: sp.q, page, status });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (sp.q) u.set("q", sp.q);
    if (status) u.set("status", status);
    u.set("page", String(p));
    return `?${u}`;
  };

  return (
    <>
      <PageHeader title="Students" description={`${total} ${total === 1 ? "student" : "students"}`} actions={<LinkButton href="/admin/students/new">Give course access</LinkButton>} />
      <PageBody>
        <form className="flex flex-wrap gap-3" role="search">
          <div className="relative min-w-64 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mist" aria-hidden />
            <Input name="q" defaultValue={sp.q} placeholder="Search by name or email" className="pl-9" aria-label="Search students" />
          </div>
          <Select name="status" defaultValue={status ?? ""} className="w-44" aria-label="Account status">
            <option value="">All accounts</option>
            <option value="ACTIVE">Active</option>
            <option value="BLOCKED">Blocked</option>
          </Select>
          <button className={buttonClass("secondary")}>Search</button>
        </form>

        {rows.length === 0 ? (
          <Empty title={sp.q ? "No students match that search" : "No students yet"} action={<LinkButton href="/admin/students/new">Give course access</LinkButton>}>
            Students appear here after you give them course access or when they first sign in.
          </Empty>
        ) : (
          <Table head={["Student", "Access", "Device", "Last sign-in", ""]}>
            {rows.map((s) => (
              <tr key={s.id} className="hover:bg-paper/60">
                <Td>
                  <Link href={`/admin/students/${s.id}`} className="flex items-center gap-3">
                    <Avatar name={s.name} email={s.email} image={s.image} size={32} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium hover:text-pen">{s.name ?? s.email}</span>
                      {s.name ? <span className="block truncate text-[0.8125rem] text-graphite">{s.email}</span> : null}
                    </span>
                  </Link>
                </Td>
                <Td>
                  {s.liveCourses > 0 ? (
                    <span className="text-sm">
                      {s.liveCourses} {s.liveCourses === 1 ? "course" : "courses"}
                      <span className="block text-[0.8125rem] text-graphite">until {formatDate(s.nextExpiry)}</span>
                    </span>
                  ) : (
                    <span className="text-sm text-graphite">No active access</span>
                  )}
                </Td>
                <Td className="text-sm text-ink-soft">{s.device ?? <span className="text-graphite">Not signed in yet</span>}</Td>
                <Td className="text-sm text-graphite">{formatRelative(s.lastLoginAt)}</Td>
                <Td className="text-right">{s.status === "BLOCKED" ? <Badge tone="bad">Blocked</Badge> : null}</Td>
              </tr>
            ))}
          </Table>
        )}

        {pages > 1 ? (
          <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
            <span className="text-graphite">
              Page {page} of {pages}
            </span>
            <span className="flex gap-2">
              {page > 1 ? <LinkButton href={qs(page - 1)} variant="secondary" size="sm">Previous</LinkButton> : null}
              {page < pages ? <LinkButton href={qs(page + 1)} variant="secondary" size="sm">Next</LinkButton> : null}
            </span>
          </nav>
        ) : null}
      </PageBody>
    </>
  );
}
