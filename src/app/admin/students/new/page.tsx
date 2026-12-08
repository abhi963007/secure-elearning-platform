import type { Metadata } from "next";
import { GrantAccessForm } from "@/components/admin/grant-access-form";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { LinkButton } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { Panel } from "@/components/ui/panel";
import { requireAdmin } from "@/server/auth/guards";
import { listCourses } from "@/server/services/admin-content";

export const metadata: Metadata = { title: "Give course access" };

export default async function NewAccessPage() {
  await requireAdmin();
  const courses = await listCourses();
  return (
    <>
      <PageHeader
        title="Give course access"
        description="After a student pays, add their Gmail here. If they already have access, the dates are updated."
        back={{ href: "/admin/students", label: "Students" }}
      />
      <PageBody>
        {courses.length === 0 ? (
          <Empty title="Create a course first" action={<LinkButton href="/admin/courses/new">New course</LinkButton>}>
            Access is given per course.
          </Empty>
        ) : (
          <Panel className="max-w-2xl">
            <GrantAccessForm courses={courses.map((c) => ({ id: c.id, title: c.title }))} />
          </Panel>
        )}
      </PageBody>
    </>
  );
}
