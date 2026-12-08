import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ExamSheet } from "@/components/student/exam-sheet";
import { AccessNotice } from "@/components/student/notice";
import { safeLoad } from "@/lib/safe-load";
import { requireStudent } from "@/server/auth/guards";
import { getAttemptSheet } from "@/server/services/tests";

export const metadata: Metadata = { title: "Test in progress" };

export default async function AttemptPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { user } = await requireStudent();
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();
  const r = await safeLoad(() => getAttemptSheet(user.id, attemptId));
  if (r.error !== null) return <AccessNotice message={r.error} />;
  if (r.data.finished) redirect(`/attempts/${attemptId}/result`);
  if (r.data.questions.length === 0) return <AccessNotice message="This test has no questions." />;

  return <ExamSheet sheet={r.data} viewer={{ name: user.name ?? user.email, email: user.email }} />;
}
