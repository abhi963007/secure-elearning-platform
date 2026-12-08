import "server-only";
import { and, asc, eq, gt, lte, sql } from "drizzle-orm";
import { db } from "../db";
import { courses, enrollments, tests, videos } from "../db/schema";
import { AppError } from "../errors";

/** SQL predicate: an enrollment that grants access right now. */
export const enrollmentIsLive = () =>
  and(
    eq(enrollments.status, "ACTIVE"),
    lte(enrollments.startsAt, sql`now()`),
    gt(enrollments.expiresAt, sql`now()`),
  );

export type StudentCourse = {
  id: string;
  slug: string;
  title: string;
  description: string;
  expiresAt: Date;
  startsAt: Date;
  state: "live" | "expired" | "revoked" | "upcoming";
  videoCount: number;
  testCount: number;
};

export async function listStudentCourses(userId: string): Promise<StudentCourse[]> {
  const rows = await db
    .select({
      id: courses.id,
      slug: courses.slug,
      title: courses.title,
      description: courses.description,
      expiresAt: enrollments.expiresAt,
      startsAt: enrollments.startsAt,
      status: enrollments.status,
      videoCount: sql<number>`(select count(*)::int from ${videos} v where v.course_id = ${courses.id} and v.is_published and not v.is_disabled)`,
      testCount: sql<number>`(select count(*)::int from ${tests} t where t.course_id = ${courses.id} and t.is_published)`,
    })
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(and(eq(enrollments.userId, userId), eq(courses.isPublished, true)))
    .orderBy(asc(courses.title));

  const now = Date.now();
  return rows.map(({ status, ...r }) => ({
    ...r,
    state:
      status === "REVOKED"
        ? "revoked"
        : r.startsAt.getTime() > now
          ? "upcoming"
          : r.expiresAt.getTime() <= now
            ? "expired"
            : "live",
  }));
}

/** Throws unless the student currently has live access to the (published) course. */
export async function assertCourseAccess(userId: string, courseId: string) {
  const [row] = await db
    .select({ id: enrollments.id, expiresAt: enrollments.expiresAt })
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(
      and(
        eq(enrollments.userId, userId),
        eq(enrollments.courseId, courseId),
        eq(courses.isPublished, true),
        enrollmentIsLive(),
      ),
    )
    .limit(1);
  if (!row) throw new AppError("Your access to this course has expired or is not active.", "FORBIDDEN");
  return row;
}

export async function getStudentCourse(userId: string, courseId: string) {
  const access = await assertCourseAccess(userId, courseId);
  const [course] = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!course) throw new AppError("Course not found.", "NOT_FOUND");

  const [courseVideos, courseTests] = await Promise.all([
    db
      .select({
        id: videos.id,
        title: videos.title,
        description: videos.description,
        durationSec: videos.durationSec,
      })
      .from(videos)
      .where(and(eq(videos.courseId, courseId), eq(videos.isPublished, true), eq(videos.isDisabled, false)))
      .orderBy(asc(videos.position), asc(videos.createdAt)),
    db
      .select({
        id: tests.id,
        title: tests.title,
        durationSec: tests.durationSec,
        maxAttempts: tests.maxAttempts,
        availableFrom: tests.availableFrom,
        availableUntil: tests.availableUntil,
        questionCount: sql<number>`(select count(*)::int from questions q where q.test_id = ${tests.id})`,
      })
      .from(tests)
      .where(and(eq(tests.courseId, courseId), eq(tests.isPublished, true)))
      .orderBy(asc(tests.position), asc(tests.createdAt)),
  ]);

  return { course, expiresAt: access.expiresAt, videos: courseVideos, tests: courseTests };
}
