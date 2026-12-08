import type { Metadata } from "next";
import { CourseForm } from "@/components/admin/course-form";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { Panel } from "@/components/ui/panel";
import { requireAdmin } from "@/server/auth/guards";

export const metadata: Metadata = { title: "New course" };

export default async function NewCoursePage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="New course" back={{ href: "/admin/courses", label: "Courses & tests" }} />
      <PageBody>
        <Panel className="max-w-2xl">
          <CourseForm />
        </Panel>
      </PageBody>
    </>
  );
}
