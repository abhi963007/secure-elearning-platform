import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { Table, Td } from "@/components/admin/table";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { formatRelative } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";
import { listCourses } from "@/server/services/admin-content";

export const metadata: Metadata = { title: "Courses & tests" };

export default async function CoursesPage() {
  await requireAdmin();
  const courses = await listCourses();
  return (
    <>
      <PageHeader title="Courses & tests" actions={<LinkButton href="/admin/courses/new">New course</LinkButton>} />
      <PageBody>
        {courses.length === 0 ? (
          <Empty title="No courses yet" action={<LinkButton href="/admin/courses/new">Create your first course</LinkButton>}>
            A course holds your recorded classes and test papers. Students get access course by course.
          </Empty>
        ) : (
          <Table head={["Course", "Classes", "Tests", "Students with access", "Updated", ""]}>
            {courses.map((c) => (
              <tr key={c.id} className="hover:bg-paper/60">
                <Td>
                  <Link href={`/admin/courses/${c.id}`} className="font-medium hover:text-pen">
                    {c.title}
                  </Link>
                </Td>
                <Td className="tabular">{c.videoCount}</Td>
                <Td className="tabular">{c.testCount}</Td>
                <Td className="tabular">{c.liveStudents}</Td>
                <Td className="text-sm text-graphite">{formatRelative(c.updatedAt)}</Td>
                <Td className="text-right">{c.isPublished ? <Badge tone="good">Visible</Badge> : <Badge>Hidden</Badge>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </PageBody>
    </>
  );
}
