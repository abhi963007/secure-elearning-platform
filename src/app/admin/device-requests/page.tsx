import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { ActionButton } from "@/components/ui/action-button";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/components/ui/cn";
import { Empty } from "@/components/ui/empty";
import { formatDate, formatRelative } from "@/lib/format";
import { requireAdmin } from "@/server/auth/guards";
import { decideDeviceRequestAction } from "@/server/actions/admin";
import { listDeviceRequests } from "@/server/services/admin-users";

export const metadata: Metadata = { title: "Device requests" };
const TABS = [
  { key: "PENDING", label: "Waiting" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
] as const;

export default async function DeviceRequestsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const { status: raw } = await searchParams;
  const status = TABS.find((t) => t.key === raw)?.key ?? "PENDING";
  const rows = await listDeviceRequests(status);

  return (
    <>
      <PageHeader
        title="Device requests"
        description="Approving removes the student's old device and registers the new one in a single step."
      />
      <PageBody>
        <nav className="flex gap-1 border-b border-rule" aria-label="Request status">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`?status=${t.key}`}
              aria-current={status === t.key ? "page" : undefined}
              className={cn("-mb-px border-b-2 px-4 py-2.5 text-[0.9375rem]", status === t.key ? "border-pen font-medium text-ink" : "border-transparent text-graphite hover:text-ink")}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        {rows.length === 0 ? (
          <Empty title={status === "PENDING" ? "No one is waiting" : "Nothing here yet"}>
            {status === "PENDING" ? "When a student signs in on a new phone or computer, their request shows up here." : null}
          </Empty>
        ) : (
          <ul className="flex flex-col gap-4">
            {rows.map((r) => (
              <li key={r.id} className="rounded-[var(--radius-panel)] border border-rule bg-surface p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <Link href={`/admin/students/${r.userId}`} className="flex items-center gap-3">
                    <Avatar name={r.name} email={r.email} image={r.image} size={40} />
                    <span>
                      <span className="block font-medium hover:text-pen">{r.name ?? r.email}</span>
                      <span className="block text-[0.8125rem] text-graphite">{r.email}</span>
                    </span>
                  </Link>
                  <span className="text-sm text-graphite">
                    {status === "PENDING" ? `Asked ${formatRelative(r.createdAt)}` : `Decided ${formatDate(r.decidedAt, true)}`}
                  </span>
                </div>

                <div className="mt-5 grid items-center gap-3 text-[0.9375rem] sm:grid-cols-[1fr_auto_1fr]">
                  <div className="rounded-[var(--radius-control)] bg-paper px-4 py-3">
                    <p className="text-[0.8125rem] text-graphite">Current device</p>
                    <p className="font-medium">{r.currentDevice ?? "None"}</p>
                    {r.currentDeviceLastSeen ? (
                      <p className="text-[0.8125rem] text-graphite">last used {formatRelative(new Date(r.currentDeviceLastSeen))}</p>
                    ) : null}
                  </div>
                  <ArrowRight className="mx-auto size-5 rotate-90 text-mist sm:rotate-0" aria-hidden />
                  <div className="rounded-[var(--radius-control)] bg-marker-wash px-4 py-3">
                    <p className="text-[0.8125rem] text-graphite">New device</p>
                    <p className="font-medium">{r.newDeviceLabel}</p>
                  </div>
                </div>

                <p className="mt-4 text-ink-soft">“{r.reason}”</p>

                {status === "PENDING" ? (
                  <div className="mt-5 flex flex-wrap gap-3">
                    <ActionButton action={decideDeviceRequestAction.bind(null, r.id, true)} pendingText="Approving…">
                      Approve new device
                    </ActionButton>
                    <ActionButton variant="secondary" confirm="Click again to reject" action={decideDeviceRequestAction.bind(null, r.id, false)} pendingText="Rejecting…">
                      Reject
                    </ActionButton>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </PageBody>
    </>
  );
}
