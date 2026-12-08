import type { Metadata } from "next";
import { ActivityFeed } from "@/components/admin/activity-feed";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { LinkButton, buttonClass } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { activityActions, activityLabel } from "@/lib/activity";
import { requireAdmin } from "@/server/auth/guards";
import { listActivity } from "@/server/services/admin-users";

export const metadata: Metadata = { title: "Activity log" };
const PAGE = 50;

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ action?: string; page?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const action = sp.action && activityActions.includes(sp.action) ? sp.action : undefined;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const rows = await listActivity({ action, page, limit: PAGE });
  const link = (p: number) => `?${new URLSearchParams({ ...(action ? { action } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader title="Activity log" description="Every sign-in, class watched, test submitted and admin change." />
      <PageBody>
        <form className="flex flex-wrap gap-3">
          <Select name="action" defaultValue={action ?? ""} className="w-72" aria-label="Filter by activity">
            <option value="">All activity</option>
            {activityActions.map((a) => (
              <option key={a} value={a}>
                {activityLabel(a)}
              </option>
            ))}
          </Select>
          <button className={buttonClass("secondary")}>Filter</button>
        </form>
        <Panel>
          <ActivityFeed rows={rows} showIp />
        </Panel>
        <nav className="flex justify-end gap-2" aria-label="Pagination">
          {page > 1 ? <LinkButton href={link(page - 1)} variant="secondary" size="sm">Newer</LinkButton> : null}
          {rows.length === PAGE ? <LinkButton href={link(page + 1)} variant="secondary" size="sm">Older</LinkButton> : null}
        </nav>
      </PageBody>
    </>
  );
}
