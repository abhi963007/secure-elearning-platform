import "server-only";
import { and, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "../db";
import {
  attempts,
  auditLogs,
  courses,
  deviceChangeRequests,
  devices,
  enrollments,
  sessions,
  tests,
  users,
} from "../db/schema";
import { AppError } from "../errors";
import { revokeAllSessions } from "../auth/session";
import { audit } from "./audit";
import { enrollmentIsLive } from "./access";

const PAGE_SIZE = 25;

/* ------------------------------------------------------------------ */
/* Overview                                                             */
/* ------------------------------------------------------------------ */

export async function getOverview() {
  const [[students], [live], [pending], [today], recent] = await Promise.all([
    db.select({ n: count() }).from(users).where(eq(users.role, "STUDENT")),
    db.select({ n: sql<number>`count(distinct ${enrollments.userId})::int` }).from(enrollments).where(enrollmentIsLive()),
    db.select({ n: count() }).from(deviceChangeRequests).where(eq(deviceChangeRequests.status, "PENDING")),
    db
      .select({ n: count() })
      .from(attempts)
      .where(sql`${attempts.submittedAt} >= date_trunc('day', now())`),
    listActivity({ limit: 12 }),
  ]);
  const [expiringSoon] = await db
    .select({ n: count() })
    .from(enrollments)
    .where(and(enrollmentIsLive(), sql`${enrollments.expiresAt} < now() + interval '7 days'`));
  return {
    students: students?.n ?? 0,
    liveStudents: live?.n ?? 0,
    pendingDeviceRequests: pending?.n ?? 0,
    testsSubmittedToday: today?.n ?? 0,
    expiringSoon: expiringSoon?.n ?? 0,
    recent,
  };
}

export async function listActivity(opts: { limit?: number; page?: number; action?: string; userId?: string }) {
  const limit = opts.limit ?? 50;
  const offset = ((opts.page ?? 1) - 1) * limit;
  const conds = [];
  if (opts.action) conds.push(eq(auditLogs.action, opts.action));
  if (opts.userId) conds.push(eq(auditLogs.subjectUserId, opts.userId));
  const actor = sql<string | null>`(select coalesce(u.name, u.email) from users u where u.id = ${auditLogs.actorId})`;
  const subject = sql<string | null>`(select coalesce(u.name, u.email) from users u where u.id = ${auditLogs.subjectUserId})`;
  return db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      createdAt: auditLogs.createdAt,
      actorName: actor,
      subjectName: subject,
      subjectUserId: auditLogs.subjectUserId,
      targetType: auditLogs.targetType,
      targetId: auditLogs.targetId,
      meta: auditLogs.meta,
      ip: auditLogs.ip,
    })
    .from(auditLogs)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit)
    .offset(offset);
}

/* ------------------------------------------------------------------ */
/* Students                                                             */
/* ------------------------------------------------------------------ */

export async function listStudents(opts: { q?: string; page?: number; status?: "ACTIVE" | "BLOCKED" }) {
  const page = Math.max(1, opts.page ?? 1);
  const conds = [eq(users.role, "STUDENT")];
  if (opts.status) conds.push(eq(users.status, opts.status));
  const q = opts.q?.trim().slice(0, 100);
  if (q) {
    const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    conds.push(or(ilike(users.email, like), ilike(users.name, like))!);
  }
  const where = and(...conds);
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        image: users.image,
        status: users.status,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        device: sql<string | null>`(select d.label from devices d where d.user_id = ${users.id} and d.status = 'ACTIVE' limit 1)`,
        liveCourses: sql<number>`(select count(*)::int from enrollments e where e.user_id = ${users.id} and e.status = 'ACTIVE' and e.starts_at <= now() and e.expires_at > now())`,
        nextExpiry: sql<Date | null>`(select min(e.expires_at) from enrollments e where e.user_id = ${users.id} and e.status = 'ACTIVE' and e.expires_at > now())`,
      })
      .from(users)
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(users).where(where),
  ]);
  return {
    rows: rows.map((r) => ({ ...r, nextExpiry: r.nextExpiry ? new Date(r.nextExpiry) : null })),
    total: total?.n ?? 0,
    page,
    pageSize: PAGE_SIZE,
  };
}

export async function getStudentDetail(userId: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || user.role !== "STUDENT") throw new AppError("Student not found.", "NOT_FOUND");

  const [deviceRows, enrollmentRows, attemptRows, activity, sessionCount, requests] = await Promise.all([
    db.select().from(devices).where(eq(devices.userId, userId)).orderBy(desc(devices.createdAt)),
    db
      .select({
        id: enrollments.id,
        courseId: enrollments.courseId,
        courseTitle: courses.title,
        startsAt: enrollments.startsAt,
        expiresAt: enrollments.expiresAt,
        status: enrollments.status,
        note: enrollments.note,
      })
      .from(enrollments)
      .innerJoin(courses, eq(courses.id, enrollments.courseId))
      .where(eq(enrollments.userId, userId))
      .orderBy(desc(enrollments.expiresAt)),
    db
      .select({
        id: attempts.id,
        testTitle: tests.title,
        attemptNumber: attempts.attemptNumber,
        status: attempts.status,
        startedAt: attempts.startedAt,
        submittedAt: attempts.submittedAt,
        score: attempts.score,
        maxScore: attempts.maxScore,
      })
      .from(attempts)
      .innerJoin(tests, eq(tests.id, attempts.testId))
      .where(eq(attempts.userId, userId))
      .orderBy(desc(attempts.startedAt))
      .limit(50),
    listActivity({ userId, limit: 40 }),
    db.select({ n: count() }).from(sessions).where(eq(sessions.userId, userId)),
    db
      .select()
      .from(deviceChangeRequests)
      .where(eq(deviceChangeRequests.userId, userId))
      .orderBy(desc(deviceChangeRequests.createdAt))
      .limit(10),
  ]);

  return {
    user,
    devices: deviceRows,
    enrollments: enrollmentRows,
    attempts: attemptRows,
    activity,
    activeSessions: sessionCount[0]?.n ?? 0,
    deviceRequests: requests,
  };
}

/** Kill switch for a student account. Blocking ends every session immediately. */
export async function setStudentBlocked(adminId: string, userId: string, blocked: boolean, reason: string) {
  await db.transaction(async (tx) => {
    const [u] = await tx
      .update(users)
      .set({ status: blocked ? "BLOCKED" : "ACTIVE", blockedReason: blocked ? reason || null : null })
      .where(and(eq(users.id, userId), eq(users.role, "STUDENT")))
      .returning({ id: users.id });
    if (!u) throw new AppError("Student not found.", "NOT_FOUND");
    if (blocked) await revokeAllSessions(userId, tx);
  });
  await audit({
    action: blocked ? "user.blocked" : "user.unblocked",
    actorId: adminId,
    subjectUserId: userId,
    meta: reason ? { reason } : undefined,
  });
}

/** Frees the student's device slot. Their next sign-in binds whichever device they use. */
export async function revokeDevice(adminId: string, deviceId: string) {
  const device = await db.transaction(async (tx) => {
    const [d] = await tx
      .update(devices)
      .set({ status: "REVOKED", revokedAt: new Date() })
      .where(and(eq(devices.id, deviceId), eq(devices.status, "ACTIVE")))
      .returning();
    if (!d) throw new AppError("That device is already revoked.", "CONFLICT");
    await tx.delete(sessions).where(eq(sessions.deviceId, d.id));
    return d;
  });
  await audit({
    action: "device.revoked",
    actorId: adminId,
    subjectUserId: device.userId,
    targetType: "device",
    targetId: device.id,
    meta: { label: device.label },
  });
  return device;
}

export async function listDeviceRequests(status: "PENDING" | "APPROVED" | "REJECTED" = "PENDING") {
  return db
    .select({
      id: deviceChangeRequests.id,
      userId: deviceChangeRequests.userId,
      email: users.email,
      name: users.name,
      image: users.image,
      newDeviceLabel: deviceChangeRequests.newDeviceLabel,
      reason: deviceChangeRequests.reason,
      status: deviceChangeRequests.status,
      createdAt: deviceChangeRequests.createdAt,
      decidedAt: deviceChangeRequests.decidedAt,
      currentDevice: sql<string | null>`(select d.label from devices d where d.user_id = ${users.id} and d.status = 'ACTIVE' limit 1)`,
      currentDeviceLastSeen: sql<Date | null>`(select d.last_seen_at from devices d where d.user_id = ${users.id} and d.status = 'ACTIVE' limit 1)`,
    })
    .from(deviceChangeRequests)
    .innerJoin(users, eq(users.id, deviceChangeRequests.userId))
    .where(eq(deviceChangeRequests.status, status))
    .orderBy(status === "PENDING" ? deviceChangeRequests.createdAt : desc(deviceChangeRequests.decidedAt))
    .limit(200);
}

/**
 * Approving atomically: revokes the old device, kills its sessions, and binds the requested device.
 * The student then signs in again from the new device.
 */
export async function decideDeviceRequest(adminId: string, requestId: string, approve: boolean) {
  const req = await db.transaction(async (tx) => {
    const [r] = await tx
      .select()
      .from(deviceChangeRequests)
      .where(eq(deviceChangeRequests.id, requestId))
      .limit(1)
      .for("update");
    if (!r || r.status !== "PENDING") throw new AppError("This request has already been handled.", "CONFLICT");

    if (approve) {
      const old = await tx
        .update(devices)
        .set({ status: "REVOKED", revokedAt: new Date() })
        .where(and(eq(devices.userId, r.userId), eq(devices.status, "ACTIVE")))
        .returning({ id: devices.id });
      await revokeAllSessions(r.userId, tx);
      await tx.insert(devices).values({ userId: r.userId, deviceHash: r.newDeviceHash, label: r.newDeviceLabel });
      if (old.length && old[0]) {
        await tx.insert(auditLogs).values({
          action: "device.revoked",
          actorId: adminId,
          subjectUserId: r.userId,
          targetType: "device",
          targetId: old[0].id,
          meta: { via: "device_change_request" },
        });
      }
    }
    await tx
      .update(deviceChangeRequests)
      .set({ status: approve ? "APPROVED" : "REJECTED", decidedBy: adminId, decidedAt: new Date() })
      .where(eq(deviceChangeRequests.id, r.id));
    return r;
  });
  await audit({
    action: approve ? "device.request_approved" : "device.request_rejected",
    actorId: adminId,
    subjectUserId: req.userId,
    targetType: "device_request",
    targetId: req.id,
    meta: { device: req.newDeviceLabel },
  });
}

/* ------------------------------------------------------------------ */
/* Access (offline payment → one-click activation)                      */
/* ------------------------------------------------------------------ */

export async function grantAccess(
  adminId: string,
  input: { email: string; name: string; courseId: string; startsAt: Date; expiresAt: Date; note: string },
) {
  const result = await db.transaction(async (tx) => {
    const [course] = await tx.select({ id: courses.id }).from(courses).where(eq(courses.id, input.courseId)).limit(1);
    if (!course) throw new AppError("Course not found.", "NOT_FOUND");

    let [user] = await tx.select().from(users).where(eq(users.email, input.email)).limit(1);
    let created = false;
    if (!user) {
      [user] = await tx.insert(users).values({ email: input.email, name: input.name || null }).returning();
      created = true;
    }
    if (!user) throw new Error("user upsert failed");
    if (user.role !== "STUDENT") throw new AppError("That email belongs to an admin account.", "CONFLICT");

    const [enrollment] = await tx
      .insert(enrollments)
      .values({
        userId: user.id,
        courseId: input.courseId,
        startsAt: input.startsAt,
        expiresAt: input.expiresAt,
        note: input.note || null,
        createdBy: adminId,
      })
      .onConflictDoUpdate({
        target: [enrollments.userId, enrollments.courseId],
        set: {
          startsAt: input.startsAt,
          expiresAt: input.expiresAt,
          status: "ACTIVE",
          note: input.note || null,
          createdBy: adminId,
        },
      })
      .returning({ id: enrollments.id });
    return { userId: user.id, enrollmentId: enrollment!.id, created };
  });

  if (result.created) await audit({ action: "user.created", actorId: adminId, subjectUserId: result.userId });
  await audit({
    action: "enrollment.granted",
    actorId: adminId,
    subjectUserId: result.userId,
    targetType: "course",
    targetId: input.courseId,
    meta: { expiresAt: input.expiresAt.toISOString() },
  });
  return result;
}

export async function revokeEnrollment(adminId: string, enrollmentId: string) {
  const [e] = await db
    .update(enrollments)
    .set({ status: "REVOKED" })
    .where(eq(enrollments.id, enrollmentId))
    .returning({ userId: enrollments.userId, courseId: enrollments.courseId });
  if (!e) throw new AppError("Enrollment not found.", "NOT_FOUND");
  await audit({
    action: "enrollment.revoked",
    actorId: adminId,
    subjectUserId: e.userId,
    targetType: "course",
    targetId: e.courseId,
  });
}

export async function studentsByIds(ids: string[]) {
  if (!ids.length) return [];
  return db.select({ id: users.id, email: users.email, name: users.name }).from(users).where(inArray(users.id, ids));
}
