import Link from "next/link";
import { activityLabel, activityTone } from "@/lib/activity";
import { formatDate, formatRelative } from "@/lib/format";
import { cn } from "../ui/cn";

type Row = {
  id: number;
  action: string;
  createdAt: Date;
  actorName: string | null;
  subjectName: string | null;
  subjectUserId: string | null;
  meta: Record<string, unknown> | null;
  ip: string | null;
};

const dot = { bad: "bg-danger", warn: "bg-marker", good: "bg-success", neutral: "bg-rule-strong" } as const;

function detail(meta: Row["meta"]) {
  if (!meta) return null;
  const parts: string[] = [];
  if (typeof meta.device === "string") parts.push(meta.device);
  if (typeof meta.label === "string") parts.push(meta.label);
  if (typeof meta.reason === "string") parts.push(`“${meta.reason}”`);
  if (meta.score !== undefined && meta.max !== undefined) parts.push(`${meta.score}/${meta.max}${meta.auto ? " (time up)" : ""}`);
  if (typeof meta.count === "number") parts.push(`${meta.count} questions`);
  if (typeof meta.expiresAt === "string") parts.push(`until ${formatDate(meta.expiresAt)}`);
  return parts.join(" · ") || null;
}

export function ActivityFeed({ rows, showIp = false }: { rows: Row[]; showIp?: boolean }) {
  if (!rows.length) return <p className="text-graphite">Nothing has happened yet.</p>;
  return (
    <ol className="flex flex-col">
      {rows.map((r) => {
        const who = r.subjectName ?? r.actorName ?? "System";
        const by = r.actorName && r.subjectName && r.actorName !== r.subjectName ? r.actorName : null;
        const d = detail(r.meta);
        return (
          <li key={r.id} className="grid grid-cols-[12px_1fr_auto] items-start gap-3 border-b border-rule py-3 last:border-0">
            <span aria-hidden className={cn("mt-2 size-2 rounded-full", dot[activityTone(r.action)])} />
            <div className="min-w-0">
              <p className="text-[0.9375rem]">
                {r.subjectUserId ? (
                  <Link href={`/admin/students/${r.subjectUserId}`} className="font-medium hover:text-pen">
                    {who}
                  </Link>
                ) : (
                  <span className="font-medium">{who}</span>
                )}{" "}
                <span className="text-ink-soft">— {activityLabel(r.action).toLowerCase()}</span>
              </p>
              {d || by || (showIp && r.ip) ? (
                <p className="truncate text-[0.8125rem] text-graphite">
                  {[d, by ? `by ${by}` : null, showIp && r.ip && r.ip !== "unknown" ? `IP ${r.ip}` : null].filter(Boolean).join(" · ")}
                </p>
              ) : null}
            </div>
            <time dateTime={r.createdAt.toISOString()} title={formatDate(r.createdAt, true)} className="whitespace-nowrap text-[0.8125rem] text-graphite">
              {formatRelative(r.createdAt)}
            </time>
          </li>
        );
      })}
    </ol>
  );
}
