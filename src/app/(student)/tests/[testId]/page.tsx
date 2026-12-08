import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { AccessNotice } from "@/components/student/notice";
import { StartTestButton } from "@/components/student/start-test-button";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatDuration } from "@/lib/format";
import { safeLoad } from "@/lib/safe-load";
import { requireStudent } from "@/server/auth/guards";
import { getTestIntro } from "@/server/services/tests";

export const metadata: Metadata = { title: "Test" };

export default async function TestIntroPage({ params }: { params: Promise<{ testId: string }> }) {
  const { user } = await requireStudent();
  const { testId } = await params;
  if (!z.uuid().safeParse(testId).success) notFound();
  const r = await safeLoad(() => getTestIntro(user.id, testId));
  if (r.error !== null) return <AccessNotice message={r.error} />;
  const { test, courseTitle, questionCount, totalMarks, attempts, openAttemptId, attemptsLeft, blockedReason } = r.data;

  const rules = [
    `${questionCount} multiple-choice questions, ${totalMarks} marks in total.`,
    `You get ${formatDuration(test.durationSec)}. The timer keeps running if you close the page, and the test submits itself when time is up.`,
    test.negativePercent > 0
      ? `Wrong answers lose ${test.negativePercent}% of that question's marks. Unanswered questions lose nothing.`
      : "There is no negative marking.",
    "Your answers save as you go, so a dropped connection won't lose them.",
    test.maxAttempts === 0
      ? "You can take this test as many times as you like."
      : `You can take this test ${test.maxAttempts === 1 ? "once" : `${test.maxAttempts} times`}${attemptsLeft !== null && attemptsLeft < test.maxAttempts ? ` (${attemptsLeft} left)` : ""}.`,
  ];

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href={`/courses/${test.courseId}`} className="inline-flex items-center gap-1 text-sm text-graphite hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden /> {courseTitle}
      </Link>
      <h1 className="mt-4 text-3xl font-semibold sm:text-4xl">{test.title}</h1>
      {test.instructions ? <p className="mt-3 whitespace-pre-line text-lg text-graphite">{test.instructions}</p> : null}

      <section className="mt-8 rounded-[var(--radius-panel)] border border-rule bg-surface p-6">
        <h2 className="text-lg font-semibold">Before you start</h2>
        <ul className="mt-4 flex flex-col gap-3">
          {rules.map((rule) => (
            <li key={rule} className="flex gap-3 text-ink-soft">
              <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-marker ring-2 ring-marker/30" />
              {rule}
            </li>
          ))}
        </ul>
        <div className="mt-8 border-t border-rule pt-6">
          {blockedReason ? (
            <p className="font-medium text-graphite">{blockedReason}</p>
          ) : (
            <StartTestButton testId={test.id} resume={Boolean(openAttemptId)} />
          )}
        </div>
      </section>

      {attempts.length ? (
        <section className="mt-10" aria-labelledby="h-attempts">
          <h2 id="h-attempts" className="text-xl font-semibold">
            Your attempts
          </h2>
          <ul className="mt-4 divide-y divide-rule rounded-[var(--radius-panel)] border border-rule bg-surface">
            {attempts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <span>
                  <span className="font-medium">Attempt {a.attemptNumber}</span>
                  <span className="ml-3 text-sm text-graphite">{formatDate(a.submittedAt ?? a.startedAt, true)}</span>
                </span>
                {a.status === "IN_PROGRESS" ? (
                  <Badge tone="warn">In progress</Badge>
                ) : (
                  <Link href={`/attempts/${a.id}/result`} className="font-medium text-pen tabular hover:underline">
                    {a.score} / {a.maxScore}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
