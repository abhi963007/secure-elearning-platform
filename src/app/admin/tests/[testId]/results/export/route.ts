import { NextResponse } from "next/server";
import { z } from "zod";
import { percent } from "@/lib/scoring";
import { getCurrentSession } from "@/server/auth/session";
import { getTestAdmin, getTestResults } from "@/server/services/admin-content";

/** CSV export of a test's results (admin only). Cells are escaped against CSV/formula injection. */
export async function GET(_req: Request, { params }: { params: Promise<{ testId: string }> }) {
  const s = await getCurrentSession();
  if (!s || s.user.role !== "ADMIN") return new NextResponse("Not found", { status: 404 });
  const { testId } = await params;
  if (!z.uuid().safeParse(testId).success) return new NextResponse("Not found", { status: 404 });

  const { test } = await getTestAdmin(testId);
  const rows = await getTestResults(testId);
  const cell = (v: unknown) => {
    let t = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return `"${t.replace(/"/g, '""')}"`;
  };
  const header = ["Name", "Email", "Attempt", "Status", "Submitted (IST)", "Correct", "Wrong", "Skipped", "Score", "Max", "Percent"];
  const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  const lines = [
    header.map(cell).join(","),
    ...rows.map((r) =>
      [
        r.name,
        r.email,
        r.attemptNumber,
        r.status,
        r.submittedAt ? fmt.format(r.submittedAt) : "",
        r.correct,
        r.wrong,
        r.unanswered,
        r.score,
        r.maxScore,
        r.score !== null ? percent(r.score, r.maxScore ?? 0) : "",
      ]
        .map(cell)
        .join(","),
    ),
  ];
  const filename = `${test.title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "results"}-results.csv`;
  return new NextResponse("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
