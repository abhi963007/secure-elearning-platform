import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActivityFeed } from "@/components/admin/activity-feed";
import { BlockForm } from "@/components/admin/block-form";
import { GrantAccessForm } from "@/components/admin/grant-access-form";
import { PageBody, PageHeader } from "@/components/admin/page-header";
import { Table, Td } from "@/components/admin/table";
import { ActionButton } from "@/components/ui/action-button";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { formatDate, formatRelative, nowMs } from "@/lib/format";
import { safeLoad } from "@/lib/safe-load";
import { requireAdmin } from "@/server/auth/guards";
import { revokeDeviceAction, revokeEnrollmentAction } from "@/server/actions/admin";
import { listCourses } from "@/server/services/admin-content";
import { getStudentDetail } from "@/server/services/admin-users";

export const metadata: Metadata = { title: "Student" };

function enrollmentState(e: { status: string; startsAt: Date; expiresAt: Date }, now: number) {
  if (e.status === "REVOKED") return <Badge tone="bad">Removed</Badge>;
  if (e.expiresAt.getTime() <= now) return <Badge>Expired</Badge>;
  if (e.startsAt.getTime() > now) return <Badge tone="info">Starts {formatDate(e.startsAt)}</Badge>;
  return <Badge tone="good">Active</Badge>;
}

export default async function StudentDetailPage({ params }: { params: Promise<{ userId: string }> }) {
  await requireAdmin();
  const { userId } = await params;
  if (!z.uuid().safeParse(userId).success) notFound();
  const r = await safeLoad(() => getStudentDetail(userId));
  if (r.error !== null) notFound();
  const d = r.data;
  const courses = await listCourses();
  const activeDevice = d.devices.find((x) => x.status === "ACTIVE");
  const now = nowMs();

  return (
    <>
      <PageHeader
        back={{ href: "/admin/students", label: "Students" }}
        title={
          <span className="flex items-center gap-4">
            <Avatar name={d.user.name} email={d.user.email} image={d.user.image} size={48} />
            <span>
              {d.user.name ?? d.user.email}
              {d.user.status === "BLOCKED" ? <Badge tone="bad" className="ml-3 align-middle">Blocked</Badge> : null}
            </span>
          </span>
        }
        description={
          <span>
            {d.user.email} · joined {formatDate(d.user.createdAt)} · last sign-in {formatRelative(d.user.lastLoginAt)}
          </span>
        }
      />
      <PageBody>
        <div className="grid gap-8 xl:grid-cols-[1.4fr_1fr]">
          <div className="flex flex-col gap-8">
            <Panel title="Course access" description="Expired or removed access stops classes and tests immediately.">
              {d.enrollments.length ? (
                <ul className="mb-6 divide-y divide-rule">
                  {d.enrollments.map((e) => (
                    <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <span className="min-w-0">
                        <span className="font-medium">{e.courseTitle}</span>
                        <span className="block text-[0.8125rem] text-graphite">
                          {formatDate(e.startsAt)} – {formatDate(new Date(e.expiresAt.getTime() - 1))}
                          {e.note ? ` · ${e.note}` : ""}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        {enrollmentState(e, now)}
                        {e.status === "ACTIVE" && e.expiresAt.getTime() > now ? (
                          <ActionButton variant="quiet-danger" size="sm" confirm="Confirm remove" action={revokeEnrollmentAction.bind(null, e.id)}>
                            Remove
                          </ActionButton>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-6 text-graphite">No course access yet.</p>
              )}
              <details className="group rounded-[var(--radius-control)] border border-rule">
                <summary className="cursor-pointer list-none px-4 py-3 font-medium text-pen marker:hidden">
                  Give or extend access
                </summary>
                <div className="border-t border-rule p-4">
                  <GrantAccessForm compact email={d.user.email} courses={courses.map((c) => ({ id: c.id, title: c.title }))} />
                </div>
              </details>
            </Panel>

            <Panel title="Test attempts">
              {d.attempts.length ? (
                <Table head={["Test", "Attempt", "Submitted", "Marks"]} className="-m-5 rounded-none border-0">
                  {d.attempts.map((a) => (
                    <tr key={a.id}>
                      <Td className="font-medium">{a.testTitle}</Td>
                      <Td className="tabular">#{a.attemptNumber}</Td>
                      <Td className="text-sm text-graphite">
                        {a.status === "IN_PROGRESS" ? <Badge tone="warn">In progress</Badge> : formatDate(a.submittedAt, true)}
                      </Td>
                      <Td className="font-medium tabular">{a.score !== null ? `${a.score} / ${a.maxScore}` : "—"}</Td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <p className="text-graphite">No tests taken yet.</p>
              )}
            </Panel>

            <Panel title="Activity">
              <ActivityFeed rows={d.activity} showIp />
            </Panel>
          </div>

          <div className="flex flex-col gap-8">
            <Panel title="Device" description="Students can use one phone or one computer.">
              {activeDevice ? (
                <div className="flex flex-col gap-3">
                  <p className="font-medium">{activeDevice.label}</p>
                  <p className="text-sm text-graphite">
                    Registered {formatDate(activeDevice.createdAt)} · last used {formatRelative(activeDevice.lastSeenAt)}
                  </p>
                  <div>
                    <ActionButton variant="secondary" size="sm" confirm="Click again to remove" action={revokeDeviceAction.bind(null, activeDevice.id)}>
                      Remove device
                    </ActionButton>
                  </div>
                  <p className="text-[0.8125rem] text-graphite">
                    Removing signs them out. The next device they sign in on becomes their device.
                  </p>
                </div>
              ) : (
                <p className="text-graphite">No device registered. Their next sign-in will register one.</p>
              )}
              {d.devices.filter((x) => x.status === "REVOKED").length ? (
                <details className="mt-5 text-sm">
                  <summary className="cursor-pointer text-graphite">Previous devices</summary>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {d.devices
                      .filter((x) => x.status === "REVOKED")
                      .map((x) => (
                        <li key={x.id} className="text-ink-soft">
                          {x.label} <span className="text-graphite">· removed {formatDate(x.revokedAt)}</span>
                        </li>
                      ))}
                  </ul>
                </details>
              ) : null}
            </Panel>

            <Panel
              title="Kill switch"
              description={
                d.user.status === "BLOCKED"
                  ? `Blocked${d.user.blockedReason ? `: “${d.user.blockedReason}”` : ""}. They can't sign in or watch anything.`
                  : "Blocking signs the student out everywhere and stops all access instantly."
              }
            >
              <BlockForm userId={d.user.id} blocked={d.user.status === "BLOCKED"} />
            </Panel>

            {d.deviceRequests.length ? (
              <Panel title="Device change requests">
                <ul className="flex flex-col gap-3 text-sm">
                  {d.deviceRequests.map((q) => (
                    <li key={q.id} className="flex items-start justify-between gap-3">
                      <span>
                        {q.newDeviceLabel}
                        <span className="block text-graphite">“{q.reason}” · {formatRelative(q.createdAt)}</span>
                      </span>
                      <Badge tone={q.status === "PENDING" ? "warn" : q.status === "APPROVED" ? "good" : "bad"}>
                        {q.status === "PENDING" ? "Waiting" : q.status === "APPROVED" ? "Approved" : "Rejected"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : null}
          </div>
        </div>
      </PageBody>
    </>
  );
}
