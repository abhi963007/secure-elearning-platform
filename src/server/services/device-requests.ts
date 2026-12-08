import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "../db";
import { deviceChangeRequests, users } from "../db/schema";
import { cookieNames } from "../auth/cookies";
import { AppError } from "../errors";
import { verifyPayload } from "../security/crypto";
import { enforceRateLimit } from "../security/rate-limit";
import { audit } from "./audit";
import type { PendingDevice } from "./login";

/** The identity of a student who was stopped by the device lock (from a signed, short-lived cookie). */
export async function readPendingDevice() {
  const token = (await cookies()).get(cookieNames.pendingDevice())?.value;
  const pending = verifyPayload<PendingDevice>("pending-device", token);
  if (!pending) return null;
  const [user] = await db
    .select({ id: users.id, email: users.email, name: users.name, status: users.status })
    .from(users)
    .where(eq(users.id, pending.uid))
    .limit(1);
  if (!user || user.status !== "ACTIVE") return null;
  const [existing] = await db
    .select({ createdAt: deviceChangeRequests.createdAt, label: deviceChangeRequests.newDeviceLabel })
    .from(deviceChangeRequests)
    .where(and(eq(deviceChangeRequests.userId, user.id), eq(deviceChangeRequests.status, "PENDING")))
    .limit(1);
  return { pending, user, existingRequest: existing ?? null };
}

export async function submitDeviceChangeRequest(reason: string) {
  const ctx = await readPendingDevice();
  if (!ctx) throw new AppError("This page has expired. Sign in again from your new device to send a request.");
  await enforceRateLimit(`device-request:${ctx.user.id}`, 5, 3600);

  const values = {
    userId: ctx.user.id,
    newDeviceHash: ctx.pending.dh,
    newDeviceLabel: ctx.pending.label,
    reason,
  };
  await db
    .insert(deviceChangeRequests)
    .values(values)
    .onConflictDoUpdate({
      target: deviceChangeRequests.userId,
      targetWhere: sql`status = 'PENDING'`,
      set: { newDeviceHash: values.newDeviceHash, newDeviceLabel: values.newDeviceLabel, reason, createdAt: new Date() },
    });
  await audit({
    action: "device.request_created",
    actorId: ctx.user.id,
    subjectUserId: ctx.user.id,
    meta: { device: ctx.pending.label },
  });
}
