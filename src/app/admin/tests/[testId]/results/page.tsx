import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { Table, Td } from "@/components/admin/table";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { formatDate } from "@/lib/format";
import { percent } from "@/lib/scoring";
import { safeLoad } from "@/lib/safe-load";
import { requireAdmin } from "@/server/auth/guards";
import { getTestAdmin, getTestResults } from "@/server/services/admin-content";

export const metadata: Metadata = { title: "Results" };

export default async function ResultsPage({ params }: { params: Promise<{ testId: string }> }) {
  await requireAdmin();
  const { testId } = await params;
  if (!z.uuid().safeParse(testId).success) notFound();
  const t = await safeLoad(() => getTestAdmin(testId));
  if (t.error !== null) notFound();
  const rows = await getTestResults(testId);
  const done = rows.filter((r) => r.status !== "IN_PROGRESS");
  const avg = done.length ? done.reduce((s, r) => s + percent(r.score ?? 0, r.maxScore ?? 0), 0) / done.length : 0;
  const passed = done.filter((r) => percent(r.score ?? 0, r.maxScore ?? 0) >= t.data.test.passPercent).length;

  return (
    <>
      <PageHeader
        back={{ href: `/admin/tests/${testId}`, label: t.data.test.title }}
        title="Results"
        description={done.length ? `${done.length} submitted · average ${Math.round(avg)}% · ${passed} passed` : "No submissions yet"}
        actions={
          done.length ? (
            <a href={`/admin/tests/${testId}/results/export`} className={buttonClass("secondary")} download>
              Download CSV
            </a>
          ) : null
        }
      />
      <PageBody>
        {rows.length === 0 ? (
          <Empty title="No attempts yet">Results appear here as soon as students submit.</Empty>
        ) : (
          <Table head={["Student", "Attempt", "Submitted", "Correct / wrong / skipped", "Marks", "%"]}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td>
                  <Link href={`/admin/students/${r.userId}`} className="font-medium hover:text-pen">
                    {r.name ?? r.email}
                  </Link>
                  {r.name ? <span className="block text-[0.8125rem] text-graphite">{r.email}</span> : null}
                </Td>
                <Td className="tabular">#{r.attemptNumber}</Td>
                <Td className="text-sm text-graphite">
                  {r.status === "IN_PROGRESS" ? <Badge tone="warn">In progress</Badge> : formatDate(r.submittedAt, true)}
                  {r.status === "AUTO_SUBMITTED" ? <span className="block text-[0.8125rem]">time ran out</span> : null}
                </Td>
                <Td className="tabular text-sm">{r.status === "IN_PROGRESS" ? "—" : `${r.correct} / ${r.wrong} / ${r.unanswered}`}</Td>
                <Td className="font-medium tabular">{r.score !== null ? `${r.score} / ${r.maxScore}` : "—"}</Td>
                <Td className="tabular">{r.score !== null ? `${percent(r.score, r.maxScore ?? 0)}%` : "—"}</Td>
              </tr>
            ))}
          </Table>
        )}
      </PageBody>
    </>
  );
}
