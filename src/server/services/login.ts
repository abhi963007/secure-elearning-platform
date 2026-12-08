import "server-only";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "../db";
import { devices, sessions, users } from "../db/schema";
import { baseCookie, cookieNames } from "../auth/cookies";
import type { GoogleClaims } from "../auth/google";
import { createSession } from "../auth/session";
import { env } from "../env";
import { signPayload } from "../security/crypto";
import { audit } from "./audit";

export type LoginOutcome =
  | { kind: "ok"; role: "STUDENT" | "ADMIN" }
  | { kind: "blocked" }
  | { kind: "device_mismatch" }
  | { kind: "account_conflict" };

export type PendingDevice = { uid: string; dh: string; label: string };
const PENDING_TTL_SEC = 30 * 60;

/** True only for the race where two first-time logins try to bind a device at once. */
function isDeviceBindRace(e: unknown) {
  const err = e as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  const pgErr = err?.code ? err : err?.cause;
  return pgErr?.code === "23505" && pgErr?.constraint === "devices_one_active_per_user_uq";
}

export async function completeGoogleLogin(
  claims: GoogleClaims,
  device: { hash: string; label: string },
): Promise<LoginOutcome> {
  const role: "ADMIN" | "STUDENT" = env().ADMIN_EMAILS.includes(claims.email) ? "ADMIN" : "STUDENT";

  const result = await db.transaction(async (tx) => {
    // 1) Resolve the account: by Google subject first, then by an email pre-registered by an admin.
    let [user] = await tx.select().from(users).where(eq(users.googleSub, claims.sub)).limit(1).for("update");
    if (!user) {
      [user] = await tx.select().from(users).where(eq(users.email, claims.email)).limit(1).for("update");
      if (user?.googleSub && user.googleSub !== claims.sub) return { outcome: { kind: "account_conflict" } as const };
    }

    const profile = {
      email: claims.email,
      googleSub: claims.sub,
      name: claims.name ?? user?.name ?? null,
      image: claims.picture ?? null,
      role,
      lastLoginAt: new Date(),
    };

    if (user) {
      [user] = await tx.update(users).set(profile).where(eq(users.id, user.id)).returning();
    } else {
      [user] = await tx.insert(users).values(profile).returning();
    }
    if (!user) throw new Error("Failed to upsert user");

    if (user.status !== "ACTIVE") return { outcome: { kind: "blocked" } as const, userId: user.id };

    // 2) Admins are not device-locked.
    if (user.role === "ADMIN") {
      await createSession(user.id, null, tx);
      return { outcome: { kind: "ok", role: "ADMIN" } as const, userId: user.id };
    }

    // 3) Students: enforce the single-device lock.
    const [active] = await tx
      .select()
      .from(devices)
      .where(and(eq(devices.userId, user.id), eq(devices.status, "ACTIVE")))
      .limit(1);

    let deviceId: string;
    let newlyBound = false;
    if (!active) {
      const [created] = await tx
        .insert(devices)
        .values({ userId: user.id, deviceHash: device.hash, label: device.label })
        .returning({ id: devices.id });
      deviceId = created!.id;
      newlyBound = true;
    } else if (active.deviceHash === device.hash) {
      deviceId = active.id;
      await tx.update(devices).set({ lastSeenAt: new Date(), label: device.label }).where(eq(devices.id, active.id));
    } else {
      return { outcome: { kind: "device_mismatch" } as const, userId: user.id };
    }

    // One live session per student: drop any other session for this account.
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    await createSession(user.id, deviceId, tx);
    return { outcome: { kind: "ok", role: "STUDENT" } as const, userId: user.id, newlyBound, deviceId };
  }).catch(async (e) => {
    // Two first-time logins racing to bind a device: the partial unique index rejects the loser.
    if (isDeviceBindRace(e)) return { outcome: { kind: "device_mismatch" } as const, userId: undefined };
    throw e;
  });

  const { outcome } = result;
  const userId = "userId" in result ? result.userId : undefined;

  if (outcome.kind === "ok") {
    await audit({ action: "auth.login", actorId: userId, subjectUserId: userId, meta: { device: device.label } });
    if ("newlyBound" in result && result.newlyBound)
      await audit({
        action: "device.bound",
        actorId: userId,
        subjectUserId: userId,
        targetType: "device",
        targetId: result.deviceId,
        meta: { label: device.label },
      });
  } else if (outcome.kind === "blocked") {
    await audit({ action: "auth.login_blocked_user", subjectUserId: userId });
  } else if (outcome.kind === "device_mismatch" && userId) {
    await audit({ action: "auth.login_blocked_device", subjectUserId: userId, meta: { device: device.label } });
    const pending: PendingDevice = { uid: userId, dh: device.hash, label: device.label };
    (await cookies()).set(cookieNames.pendingDevice(), signPayload("pending-device", pending, PENDING_TTL_SEC), {
      ...baseCookie(),
      maxAge: PENDING_TTL_SEC,
    });
  }
  return outcome;
}
