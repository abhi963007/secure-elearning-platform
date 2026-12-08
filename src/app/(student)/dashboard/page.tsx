import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ClipboardList, PlayCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Empty } from "@/components/ui/empty";
import { formatDate } from "@/lib/format";
import { requireStudent } from "@/server/auth/guards";
import { listStudentCourses, type StudentCourse } from "@/server/services/access";

export const metadata: Metadata = { title: "My courses" };

function daysLeft(d: Date) {
  return Math.ceil((d.getTime() - Date.now()) / 86_400_000);
}

export default async function DashboardPage() {
  const { user } = await requireStudent();
  const courses = await listStudentCourses(user.id);
  const live = courses.filter((c) => c.state === "live");
  const other = courses.filter((c) => c.state !== "live");
  const firstName = (user.name ?? "").split(" ")[0] || "there";

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold sm:text-4xl">Hi {firstName}</h1>
      <p className="mt-2 text-lg text-graphite">
        {live.length ? "Pick up where you left off." : "You don't have an active course right now."}
      </p>

      <section className="mt-10" aria-labelledby="live-h">
        <h2 id="live-h" className="sr-only">
          Active courses
        </h2>
        {live.length === 0 ? (
          <Empty title="No active courses">
            When your institute activates a course for <strong>{user.email}</strong>, it will appear here. If you&apos;ve
            already paid, ask them to activate your access.
          </Empty>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2">
            {live.map((c) => (
              <CourseItem key={c.id} c={c} />
            ))}
          </ul>
        )}
      </section>

      {other.length ? (
        <section className="mt-14" aria-labelledby="past-h">
          <h2 id="past-h" className="text-xl font-semibold">
            Ended or upcoming
          </h2>
          <ul className="mt-4 divide-y divide-rule rounded-[var(--radius-panel)] border border-rule bg-surface">
            {other.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <span className="font-medium">{c.title}</span>
                <span className="text-sm text-graphite">
                  {c.state === "upcoming"
                    ? `Opens ${formatDate(c.startsAt)}`
                    : c.state === "revoked"
                      ? "Access removed"
                      : `Ended ${formatDate(c.expiresAt)}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

function CourseItem({ c }: { c: StudentCourse }) {
  const left = daysLeft(c.expiresAt);
  return (
    <li>
      <Link
        href={`/courses/${c.id}`}
        className="group flex h-full flex-col rounded-[var(--radius-panel)] border border-rule bg-surface p-6 transition-[border-color,box-shadow] hover:border-pen/40 hover:shadow-[var(--shadow-lift)]"
      >
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-full bg-pen-wash text-pen">
            <BookOpen className="size-5" aria-hidden />
          </span>
          {left <= 7 ? (
            <Badge tone="warn">{left <= 1 ? "Ends today" : `${left} days left`}</Badge>
          ) : (
            <span className="text-sm text-graphite">Until {formatDate(c.expiresAt)}</span>
          )}
        </div>
        <h3 className="mt-5 text-xl font-semibold group-hover:text-pen-dark">{c.title}</h3>
        {c.description ? <p className="mt-2 line-clamp-2 text-graphite">{c.description}</p> : null}
        <div className="mt-auto flex gap-5 pt-6 text-sm text-ink-soft">
          <span className="inline-flex items-center gap-1.5">
            <PlayCircle className="size-4 text-graphite" aria-hidden />
            {c.videoCount} {c.videoCount === 1 ? "class" : "classes"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ClipboardList className="size-4 text-graphite" aria-hidden />
            {c.testCount} {c.testCount === 1 ? "test" : "tests"}
          </span>
        </div>
      </Link>
    </li>
  );
}
