import "server-only";
import { db, type Tx } from "../db";
import { auditLogs } from "../db/schema";
import { clientIp } from "../security/request";

export type AuditAction =
  | "auth.login"
  | "auth.logout"
  | "auth.login_blocked_device"
  | "auth.login_blocked_user"
  | "device.bound"
  | "device.revoked"
  | "device.request_created"
  | "device.request_approved"
  | "device.request_rejected"
  | "user.blocked"
  | "user.unblocked"
  | "user.created"
  | "enrollment.granted"
  | "enrollment.revoked"
  | "course.saved"
  | "course.deleted"
  | "video.saved"
  | "video.deleted"
  | "video.disabled"
  | "video.enabled"
  | "video.play"
  | "test.saved"
  | "test.deleted"
  | "question.saved"
  | "question.deleted"
  | "questions.imported"
  | "attempt.started"
  | "attempt.submitted";

export async function audit(
  entry: {
    action: AuditAction;
    actorId?: string | null;
    subjectUserId?: string | null;
    targetType?: string;
    targetId?: string;
    meta?: Record<string, unknown>;
  },
  tx?: Tx,
) {
  try {
    await (tx ?? db).insert(auditLogs).values({ ...entry, ip: await clientIp().catch(() => null) });
  } catch (e) {
    // Auditing must never break the user-facing operation.
    console.error("[audit] failed to write", entry.action, (e as Error).message);
  }
}
