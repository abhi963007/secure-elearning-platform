import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, Minus, X } from "lucide-react";
import { z } from "zod";
import { AccessNotice } from "@/components/student/notice";
import { LinkButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { formatDate } from "@/lib/format";
import { safeLoad } from "@/lib/safe-load";
import { requireStudent } from "@/server/auth/guards";
import { getAttemptResult } from "@/server/services/tests";

export const metadata: Metadata = { title: "Result" };
const LETTERS = ["A", "B", "C", "D", "E", "F"];

export default async function ResultPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { user } = await requireStudent();
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();
  const r = await safeLoad(() => getAttemptResult(user.id, attemptId));
  if (r.error !== null) return <AccessNotice message={r.error} />;
  if (r.data.pending) redirect(`/attempts/${attemptId}`);
  const res = r.data;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <p className="text-graphite">
        {res.title} · Attempt {res.attemptNumber}
        {res.status === "AUTO_SUBMITTED" ? " · submitted when time ran out" : ""}
      </p>

      <section className="mt-6 border-b border-rule pb-10" aria-label="Your marks">
        <p className="font-display text-[4.5rem] font-semibold leading-none tabular sm:text-[6rem]">
          <span className="highlight">{res.score}</span>
          <span className="text-3xl font-medium text-mist sm:text-4xl"> / {res.maxScore}</span>
        </p>
        <p className="mt-4 text-lg">
          {res.percent}% ·{" "}
          <span className={res.passed ? "font-medium text-success" : "font-medium text-danger"}>
            {res.passed ? "Passed" : `Below the ${res.passPercent}% pass mark`}
          </span>
        </p>
        <dl className="mt-8 grid max-w-md grid-cols-3 gap-4">
          <Stat label="Correct" value={res.correct} />
          <Stat label="Wrong" value={res.wrong} />
          <Stat label="Skipped" value={res.unanswered} />
        </dl>
        {res.negativePercent > 0 && res.wrong > 0 ? (
          <p className="mt-4 text-sm text-graphite">Includes negative marking of {res.negativePercent}% per wrong answer.</p>
        ) : null}
        <p className="mt-2 text-sm text-graphite">Submitted {formatDate(res.submittedAt, true)}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <LinkButton href={`/tests/${res.testId}`} variant="secondary">
            Back to test
          </LinkButton>
          <LinkButton href={`/courses/${res.courseId}`} variant="ghost">
            Course
          </LinkButton>
        </div>
      </section>

      {res.review.length ? (
        <section className="mt-10" aria-labelledby="review-h">
          <h2 id="review-h" className="text-2xl font-semibold">
            Answer review
          </h2>
          <ol className="mt-6 flex flex-col gap-6">
            {res.review.map((q, i) => {
              const outcome = !q.chosen ? "skipped" : q.chosen === q.correct ? "correct" : "wrong";
              return (
                <li key={q.id} className="rounded-[var(--radius-panel)] border border-rule bg-surface p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-display font-semibold tabular">Question {i + 1}</span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 font-medium",
                        outcome === "correct" ? "text-success" : outcome === "wrong" ? "text-danger" : "text-graphite",
                      )}
                    >
                      {outcome === "correct" ? <Check className="size-4" aria-hidden /> : outcome === "wrong" ? <X className="size-4" aria-hidden /> : <Minus className="size-4" aria-hidden />}
                      {outcome === "correct" ? "Correct" : outcome === "wrong" ? "Wrong" : "Not answered"}
                    </span>
                  </div>
                  <p className="mt-3 whitespace-pre-line">{q.text}</p>
                  {q.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={q.imageUrl} alt="" className="mt-3 max-h-64 rounded-[var(--radius-control)] border border-rule" />
                  ) : null}
                  <ul className="mt-4 flex flex-col gap-2">
                    {q.options.map((o, oi) => {
                      const isCorrect = o.id === q.correct;
                      const isChosen = o.id === q.chosen;
                      return (
                        <li
                          key={o.id}
                          className={cn(
                            "flex items-start gap-3 rounded-[var(--radius-control)] px-3 py-2",
                            isCorrect && "bg-success-wash",
                            isChosen && !isCorrect && "bg-danger-wash",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold",
                              isCorrect ? "border-success bg-success text-white" : isChosen ? "border-danger bg-danger text-white" : "border-rule-strong text-graphite",
                            )}
                          >
                            {LETTERS[oi]}
                          </span>
                          <span className="pt-0.5">
                            {o.text}
                            {isChosen ? <span className="ml-2 text-sm text-graphite">(your answer)</span> : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {q.explanation ? (
                    <p className="mt-4 border-l-4 border-marker pl-3 text-sm leading-relaxed text-ink-soft">{q.explanation}</p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>
      ) : (
        <p className="mt-8 text-graphite">
          Your institute shares marks only for this test. <Link href={`/tests/${res.testId}`} className="text-pen hover:underline">See all attempts</Link>
        </p>
      )}
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-sm text-graphite">{label}</dt>
      <dd className="font-display text-3xl font-semibold tabular">{value}</dd>
    </div>
  );
}
