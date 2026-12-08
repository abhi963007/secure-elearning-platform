import type { Metadata } from "next";
import Link from "next/link";
import { ActivityFeed } from "@/components/admin/activity-feed";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { LinkButton } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { requireAdmin } from "@/server/auth/guards";
import { getOverview } from "@/server/services/admin-users";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminHome() {
  await requireAdmin();
  const o = await getOverview();

  const figures = [
    { label: "Students", value: o.students, href: "/admin/students" },
    { label: "With active access", value: o.liveStudents, href: "/admin/students?status=ACTIVE" },
    { label: "Access ending in 7 days", value: o.expiringSoon, href: "/admin/students" },
    { label: "Tests submitted today", value: o.testsSubmittedToday, href: "/admin/courses" },
  ];

  return (
    <>
      <PageHeader
        title="Overview"
        actions={
          <LinkButton href="/admin/students/new">Give course access</LinkButton>
        }
      />
      <PageBody>
        {o.pendingDeviceRequests > 0 ? (
          <Link
            href="/admin/device-requests"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-marker bg-marker-wash px-5 py-4 hover:brightness-[0.98]"
          >
            <span>
              <strong className="font-semibold">
                {o.pendingDeviceRequests} {o.pendingDeviceRequests === 1 ? "student is" : "students are"} waiting
              </strong>{" "}
              to switch to a new device.
            </span>
            <span className="font-medium text-ink">Review requests</span>
          </Link>
        ) : null}

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-panel)] border border-rule bg-rule lg:grid-cols-4">
          {figures.map((f) => (
            <Link key={f.label} href={f.href} className="bg-surface px-5 py-5 hover:bg-paper">
              <dt className="text-sm text-graphite">{f.label}</dt>
              <dd className="mt-1 font-display text-4xl font-semibold tabular">{f.value}</dd>
            </Link>
          ))}
        </dl>

        <Panel title="Recent activity" actions={<LinkButton href="/admin/activity" variant="ghost" size="sm">See all</LinkButton>}>
          <ActivityFeed rows={o.recent} />
        </Panel>
      </PageBody>
    </>
  );
}
