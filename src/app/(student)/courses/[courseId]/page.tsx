import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Clock, Play } from "lucide-react";
import { z } from "zod";
import { AccessNotice } from "@/components/student/notice";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatDuration, nowMs } from "@/lib/format";
import { safeLoad } from "@/lib/safe-load";
import { requireStudent } from "@/server/auth/guards";
import { getStudentCourse } from "@/server/services/access";

export const metadata: Metadata = { title: "Course" };

export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { user } = await requireStudent();
  const { courseId } = await params;
  if (!z.uuid().safeParse(courseId).success) notFound();
  const r = await safeLoad(() => getStudentCourse(user.id, courseId));
  if (r.error !== null) return <AccessNotice message={r.error} />;
  const { course, expiresAt, videos, tests } = r.data;
  const now = nowMs();

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm text-graphite hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden /> My courses
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-semibold sm:text-4xl">{course.title}</h1>
          {course.description ? <p className="mt-3 text-lg text-graphite">{course.description}</p> : null}
        </div>
        <p className="text-sm text-graphite">Access until {formatDate(expiresAt, true)}</p>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="classes-h">
          <h2 id="classes-h" className="text-xl font-semibold">
            Classes
          </h2>
          {videos.length === 0 ? (
            <p className="mt-4 text-graphite">No classes have been added yet.</p>
          ) : (
            <ol className="mt-4 divide-y divide-rule rounded-[var(--radius-panel)] border border-rule bg-surface">
              {videos.map((v, i) => (
                <li key={v.id}>
                  <Link href={`/classes/${v.id}`} className="group flex items-center gap-4 px-5 py-4 hover:bg-paper">
                    <span className="w-7 shrink-0 font-display text-sm text-mist tabular">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium group-hover:text-pen-dark">{v.title}</span>
                      {v.durationSec ? <span className="text-sm text-graphite">{formatDuration(v.durationSec)}</span> : null}
                    </span>
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-rule-strong text-ink-soft group-hover:border-pen group-hover:bg-pen group-hover:text-white">
                      <Play className="size-4 translate-x-px" aria-hidden />
                      <span className="sr-only">Watch</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-labelledby="tests-h">
          <h2 id="tests-h" className="text-xl font-semibold">
            Tests
          </h2>
          {tests.length === 0 ? (
            <p className="mt-4 text-graphite">No tests yet.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {tests.map((t) => {
                const opensLater = t.availableFrom && t.availableFrom.getTime() > now;
                const closed = t.availableUntil && t.availableUntil.getTime() <= now;
                return (
                  <li key={t.id}>
                    <Link
                      href={`/tests/${t.id}`}
                      className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-rule bg-surface px-5 py-4 hover:border-pen/40"
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className="font-medium">{t.title}</span>
                        {opensLater ? (
                          <Badge tone="info">Opens {formatDate(t.availableFrom, true)}</Badge>
                        ) : closed ? (
                          <Badge>Closed</Badge>
                        ) : null}
                      </span>
                      <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-graphite">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="size-3.5" aria-hidden />
                          {formatDuration(t.durationSec)}
                        </span>
                        <span>{t.questionCount} questions</span>
                        <span>{t.maxAttempts === 0 ? "Unlimited attempts" : `${t.maxAttempts} ${t.maxAttempts === 1 ? "attempt" : "attempts"}`}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
