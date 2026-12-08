import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { AccessNotice } from "@/components/student/notice";
import { SecurePlayer } from "@/components/student/secure-player";
import { cn } from "@/components/ui/cn";
import { formatDuration } from "@/lib/format";
import { safeLoad } from "@/lib/safe-load";
import { requireStudent } from "@/server/auth/guards";
import { getVideoPage } from "@/server/services/videos";

export const metadata: Metadata = { title: "Class" };

export default async function ClassPage({ params }: { params: Promise<{ videoId: string }> }) {
  const { user } = await requireStudent();
  const { videoId } = await params;
  if (!z.uuid().safeParse(videoId).success) notFound();
  const r = await safeLoad(() => getVideoPage(user.id, videoId));
  if (r.error !== null) return <AccessNotice message={r.error} />;
  const v = r.data;
  const index = v.playlist.findIndex((p) => p.id === v.id);
  const next = v.playlist[index + 1];

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Link href={`/courses/${v.courseId}`} className="inline-flex items-center gap-1 text-sm text-graphite hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden /> {v.courseTitle}
      </Link>

      <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div>
          <SecurePlayer videoId={v.id} drm={v.provider === "VDOCIPHER"} viewer={{ name: user.name ?? user.email, email: user.email }} />
          <h1 className="mt-6 text-2xl font-semibold sm:text-3xl">{v.title}</h1>
          {v.description ? <p className="mt-3 max-w-prose whitespace-pre-line text-graphite">{v.description}</p> : null}
          {next ? (
            <Link href={`/classes/${next.id}`} className="mt-6 inline-flex text-pen hover:underline">
              Next class: {next.title}
            </Link>
          ) : null}
        </div>

        <aside aria-label="All classes in this course">
          <h2 className="text-sm font-semibold text-graphite">In this course</h2>
          <ol className="mt-3 flex flex-col">
            {v.playlist.map((p, i) => (
              <li key={p.id}>
                <Link
                  href={`/classes/${p.id}`}
                  aria-current={p.id === v.id ? "page" : undefined}
                  className={cn(
                    "flex items-start gap-3 rounded-[var(--radius-control)] px-3 py-2.5 text-sm hover:bg-surface",
                    p.id === v.id && "bg-marker-wash font-medium",
                  )}
                >
                  <span className="w-5 shrink-0 text-mist tabular">{i + 1}</span>
                  <span className="flex-1">{p.title}</span>
                  {p.durationSec ? <span className="text-graphite tabular">{formatDuration(p.durationSec)}</span> : null}
                </Link>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </main>
  );
}
