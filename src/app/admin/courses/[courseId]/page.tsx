import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CourseForm } from "@/components/admin/course-form";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { TestForm } from "@/components/admin/test-form";
import { VideoForm } from "@/components/admin/video-form";
import { ActionButton } from "@/components/ui/action-button";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { formatDuration } from "@/lib/format";
import { safeLoad } from "@/lib/safe-load";
import { requireAdmin } from "@/server/auth/guards";
import { deleteCourseAction, deleteVideoAction, toggleVideoAction } from "@/server/actions/admin";
import { getCourseAdmin } from "@/server/services/admin-content";

export const metadata: Metadata = { title: "Course" };

export default async function CourseAdminPage({ params }: { params: Promise<{ courseId: string }> }) {
  await requireAdmin();
  const { courseId } = await params;
  if (!z.uuid().safeParse(courseId).success) notFound();
  const r = await safeLoad(() => getCourseAdmin(courseId));
  if (r.error !== null) notFound();
  const { course, videos, tests } = r.data;
  const nextPos = videos.length ? Math.max(...videos.map((v) => v.position)) + 1 : 1;

  return (
    <>
      <PageHeader
        back={{ href: "/admin/courses", label: "Courses & tests" }}
        title={course.title}
        description={course.isPublished ? "Visible to students with access" : "Hidden from students"}
        actions={
          <Link href={`/admin/students/new`} className="inline-flex h-10 items-center rounded-[var(--radius-control)] px-4 text-[0.9375rem] font-medium text-pen hover:bg-pen-wash">
            Give access to a student
          </Link>
        }
      />
      <PageBody>
        <div className="grid gap-8 xl:grid-cols-[1.5fr_1fr]">
          <div className="flex flex-col gap-8">
            <Panel title="Classes" description="Turning a class off blocks playback instantly, even mid-way through a video.">
              {videos.length ? (
                <ol className="-mx-5 -mt-5 mb-5 divide-y divide-rule border-b border-rule">
                  {videos.map((v) => (
                    <li key={v.id}>
                      <details className="group">
                        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-5 py-3 hover:bg-paper/60">
                          <span className="w-8 text-sm text-mist tabular">{v.position}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{v.title}</span>
                            <span className="text-[0.8125rem] text-graphite">
                              {v.provider === "VDOCIPHER" ? "VdoCipher DRM" : "Bunny Stream"}
                              {v.durationSec ? ` · ${formatDuration(v.durationSec)}` : ""}
                            </span>
                          </span>
                          {v.isDisabled ? <Badge tone="bad">Turned off</Badge> : !v.isPublished ? <Badge>Hidden</Badge> : <Badge tone="good">Live</Badge>}
                        </summary>
                        <div className="border-t border-rule bg-paper/40 px-5 py-5">
                          <div className="mb-5 flex flex-wrap gap-2">
                            <ActionButton
                              size="sm"
                              variant={v.isDisabled ? "primary" : "danger"}
                              action={toggleVideoAction.bind(null, v.id, !v.isDisabled)}
                            >
                              {v.isDisabled ? "Turn class back on" : "Turn off now"}
                            </ActionButton>
                            <ActionButton size="sm" variant="quiet-danger" confirm="Click again to delete" action={deleteVideoAction.bind(null, v.id)}>
                              Delete class
                            </ActionButton>
                          </div>
                          <VideoForm courseId={course.id} video={v} />
                        </div>
                      </details>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mb-5 text-graphite">No classes yet. Upload videos to your video library, then add them here by ID.</p>
              )}
              <details>
                <summary className="cursor-pointer list-none font-medium text-pen">Add a class</summary>
                <div className="mt-4">
                  <VideoForm courseId={course.id} nextPosition={nextPos} />
                </div>
              </details>
            </Panel>

            <Panel title="Tests">
              {tests.length ? (
                <ul className="-mx-5 -mt-5 mb-5 divide-y divide-rule border-b border-rule">
                  {tests.map((t) => (
                    <li key={t.id}>
                      <Link href={`/admin/tests/${t.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-paper/60">
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{t.title}</span>
                          <span className="text-[0.8125rem] text-graphite">
                            {t.questionCount} questions · {formatDuration(t.durationSec)} · {t.attemptCount} attempts so far
                          </span>
                        </span>
                        {t.isPublished ? <Badge tone="good">Visible</Badge> : <Badge>Hidden</Badge>}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-5 text-graphite">No tests yet.</p>
              )}
              <details>
                <summary className="cursor-pointer list-none font-medium text-pen">Create a test</summary>
                <div className="mt-4">
                  <TestForm courseId={course.id} />
                </div>
              </details>
            </Panel>
          </div>

          <div className="flex flex-col gap-8">
            <Panel title="Course details">
              <CourseForm course={course} />
            </Panel>
            <Panel title="Delete course" description="Only possible while no student has ever had access. Otherwise, hide it instead.">
              <ActionButton variant="quiet-danger" confirm="Click again to delete for good" action={deleteCourseAction.bind(null, course.id)}>
                Delete course
              </ActionButton>
            </Panel>
          </div>
        </div>
      </PageBody>
    </>
  );
}
