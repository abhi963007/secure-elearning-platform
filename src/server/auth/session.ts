import "server-only";
import { eq, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { db, type Tx } from "../db";
import { devices, sessions, users } from "../db/schema";
import { randomToken, safeEqual, sha256 } from "../security/crypto";
import { clientIp, userAgent } from "../security/request";
import { baseCookie, cookieNames } from "./cookies";
import { deviceHashFromCookie } from "./device";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  role: "STUDENT" | "ADMIN";
};

export type CurrentSession = { sessionId: string; user: SessionUser; deviceId: string | null };

/** Creates a DB session and sets the cookie. Callable only from Route Handlers / Server Actions. */
export async function createSession(userId: string, deviceId: string | null, tx?: Tx) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await (tx ?? db).insert(sessions).values({
    id: sha256(token),
    userId,
    deviceId,
    expiresAt,
    ip: await clientIp(),
    userAgent: await userAgent(),
  });
  (await cookies()).set(cookieNames.session(), token, { ...baseCookie(), expires: expiresAt });
}

export async function destroyCurrentSession() {
  const jar = await cookies();
  const token = jar.get(cookieNames.session())?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, sha256(token)));
  jar.delete(cookieNames.session());
}

/** Kill every session of a user (used by kill switch, device revocation, device change approval). */
export async function revokeAllSessions(userId: string, tx?: Tx) {
  await (tx ?? db).delete(sessions).where(eq(sessions.userId, userId));
}

/**
 * Resolves and validates the current session. Memoised per request.
 * A session is valid only if:
 *  - it exists and has not expired,
 *  - the user is ACTIVE (admin kill switch),
 *  - for students: it is bound to the user's ACTIVE device AND the browser presents that device's cookie.
 */
export const getCurrentSession = cache(async (): Promise<CurrentSession | null> => {
  const jar = await cookies();
  const token = jar.get(cookieNames.session())?.value;
  if (!token || token.length > 128) return null;

  const id = sha256(token);
  const rows = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt,
      deviceId: sessions.deviceId,
      user: {
        id: users.id,
        email: users.email,
        name: users.name,
        image: users.image,
        role: users.role,
        status: users.status,
      },
      deviceHash: devices.deviceHash,
      deviceStatus: devices.status,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(devices, eq(devices.id, sessions.deviceId))
    .where(eq(sessions.id, id))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  if (row.expiresAt.getTime() <= Date.now()) {
    await db.delete(sessions).where(eq(sessions.id, id));
    return null;
  }
  if (row.user.status !== "ACTIVE") return null;

  if (row.user.role === "STUDENT") {
    if (!row.deviceId || row.deviceStatus !== "ACTIVE" || !row.deviceHash) return null;
    const presented = deviceHashFromCookie(jar.get(cookieNames.device())?.value);
    if (!presented || !safeEqual(presented, row.deviceHash)) return null;
  }

  if (Date.now() - row.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    const now = new Date();
    void db
      .update(sessions)
      .set({ lastSeenAt: now })
      .where(eq(sessions.id, id))
      .then(() =>
        row.deviceId ? db.update(devices).set({ lastSeenAt: now }).where(eq(devices.id, row.deviceId)) : undefined,
      )
      .catch(() => undefined);
  }

  const user: SessionUser = {
    id: row.user.id,
    email: row.user.email,
    name: row.user.name,
    image: row.user.image,
    role: row.user.role,
  };
  return { sessionId: row.sessionId, user, deviceId: row.deviceId };
});

export async function purgeExpiredSessions() {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
