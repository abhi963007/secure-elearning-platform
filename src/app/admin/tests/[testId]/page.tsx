import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CsvImport } from "@/components/admin/csv-import";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { QuestionForm } from "@/components/admin/question-form";
import { TestForm } from "@/components/admin/test-form";
import { ActionButton } from "@/components/ui/action-button";
import { LinkButton } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { safeLoad } from "@/lib/safe-load";
import { requireAdmin } from "@/server/auth/guards";
import { deleteQuestionAction, deleteTestAction } from "@/server/actions/admin";
import { getTestAdmin } from "@/server/services/admin-content";

export const metadata: Metadata = { title: "Test" };
const LETTERS = ["A", "B", "C", "D", "E", "F"];

export default async function TestAdminPage({ params }: { params: Promise<{ testId: string }> }) {
  await requireAdmin();
  const { testId } = await params;
  if (!z.uuid().safeParse(testId).success) notFound();
  const r = await safeLoad(() => getTestAdmin(testId));
  if (r.error !== null) notFound();
  const { test, course, questions } = r.data;
  const totalMarks = questions.reduce((s, q) => s + q.marks, 0);
  const nextPos = questions.length ? Math.max(...questions.map((q) => q.position)) + 1 : 1;

  return (
    <>
      <PageHeader
        back={{ href: `/admin/courses/${course.id}`, label: course.title }}
        title={test.title}
        description={`${questions.length} questions · ${totalMarks} marks${test.isPublished ? "" : " · hidden from students"}`}
        actions={<LinkButton href={`/admin/tests/${test.id}/results`} variant="secondary">Results</LinkButton>}
      />
      <PageBody>
        <div className="grid gap-8 xl:grid-cols-[1.5fr_1fr]">
          <div className="flex flex-col gap-8">
            <Panel title="Questions">
              {questions.length ? (
                <ol className="-mx-5 -mt-5 mb-5 divide-y divide-rule border-b border-rule">
                  {questions.map((q, i) => (
                    <li key={q.id}>
                      <details>
                        <summary className="flex cursor-pointer list-none gap-4 px-5 py-3 hover:bg-paper/60">
                          <span className="w-6 shrink-0 font-display text-sm text-mist tabular">{i + 1}</span>
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2">{q.text}</span>
                            <span className="text-[0.8125rem] text-graphite">
                              Answer {LETTERS[q.options.findIndex((o) => o.id === q.correctOptionId)]} · {q.marks} {q.marks === 1 ? "mark" : "marks"}
                              {q.imageUrl ? " · has image" : ""}
                            </span>
                          </span>
                        </summary>
                        <div className="border-t border-rule bg-paper/40 px-5 py-5">
                          <QuestionForm testId={test.id} question={q} />
                          <div className="mt-4 border-t border-rule pt-4">
                            <ActionButton size="sm" variant="quiet-danger" confirm="Click again to delete" action={deleteQuestionAction.bind(null, q.id)}>
                              Delete question
                            </ActionButton>
                          </div>
                        </div>
                      </details>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mb-5 text-graphite">No questions yet. Add them one by one or import a CSV file.</p>
              )}
              <details open={questions.length === 0}>
                <summary className="cursor-pointer list-none font-medium text-pen">Add a question</summary>
                <div className="mt-4">
                  <QuestionForm testId={test.id} nextPosition={nextPos} />
                </div>
              </details>
            </Panel>

            <Panel title="Import from CSV" description="Add many questions at once from a spreadsheet.">
              <CsvImport testId={test.id} />
            </Panel>
          </div>

          <div className="flex flex-col gap-8">
            <Panel title="Settings">
              <TestForm courseId={course.id} test={test} />
            </Panel>
            <Panel title="Delete test" description="This also deletes every student's attempts and marks for it.">
              <ActionButton variant="quiet-danger" confirm="Click again to delete for good" action={deleteTestAction.bind(null, test.id)}>
                Delete test
              </ActionButton>
            </Panel>
          </div>
        </div>
      </PageBody>
    </>
  );
}
