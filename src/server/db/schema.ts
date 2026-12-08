import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Enums                                                                */
/* ------------------------------------------------------------------ */

export const userRole = pgEnum("user_role", ["STUDENT", "ADMIN"]);
export const userStatus = pgEnum("user_status", ["ACTIVE", "BLOCKED"]);
export const deviceStatus = pgEnum("device_status", ["ACTIVE", "REVOKED"]);
export const requestStatus = pgEnum("request_status", ["PENDING", "APPROVED", "REJECTED"]);
export const enrollmentStatus = pgEnum("enrollment_status", ["ACTIVE", "REVOKED"]);
export const videoProvider = pgEnum("video_provider", ["BUNNY", "VDOCIPHER"]);
export const resultMode = pgEnum("result_mode", ["SCORE_ONLY", "SCORE_AND_ANSWERS"]);
export const attemptStatus = pgEnum("attempt_status", ["IN_PROGRESS", "SUBMITTED", "AUTO_SUBMITTED"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/* ------------------------------------------------------------------ */
/* Identity                                                             */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name"),
    image: text("image"),
    googleSub: text("google_sub"),
    role: userRole("role").notNull().default("STUDENT"),
    status: userStatus("status").notNull().default("ACTIVE"),
    blockedReason: text("blocked_reason"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("users_email_uq").on(t.email),
    uniqueIndex("users_google_sub_uq").on(t.googleSub),
  ],
);

/**
 * A device is identified by an HMAC of a random, httpOnly device cookie.
 * Exactly one ACTIVE device per user is enforced by a partial unique index,
 * so the single-device rule holds even under concurrent logins.
 */
export const devices = pgTable(
  "devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceHash: text("device_hash").notNull(),
    label: text("label").notNull().default("Unknown device"),
    status: deviceStatus("status").notNull().default("ACTIVE"),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("devices_one_active_per_user_uq")
      .on(t.userId)
      .where(sql`${t.status} = 'ACTIVE'`),
    index("devices_user_idx").on(t.userId),
  ],
);

/** Server-side sessions. `id` is the SHA-256 of the cookie token; the raw token is never stored. */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id").references(() => devices.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)],
);

export const deviceChangeRequests = pgTable(
  "device_change_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    newDeviceHash: text("new_device_hash").notNull(),
    newDeviceLabel: text("new_device_label").notNull(),
    reason: text("reason").notNull(),
    status: requestStatus("status").notNull().default("PENDING"),
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("device_requests_one_pending_uq")
      .on(t.userId)
      .where(sql`${t.status} = 'PENDING'`),
    index("device_requests_status_idx").on(t.status, t.createdAt),
  ],
);

/* ------------------------------------------------------------------ */
/* Catalogue & access                                                   */
/* ------------------------------------------------------------------ */

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    isPublished: boolean("is_published").notNull().default(false),
    ...timestamps,
  },
  (t) => [uniqueIndex("courses_slug_uq").on(t.slug)],
);

/** A student's access to a course. Access is valid while ACTIVE and now() is within [startsAt, expiresAt). */
export const enrollments = pgTable(
  "enrollments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    status: enrollmentStatus("status").notNull().default("ACTIVE"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("enrollments_user_course_uq").on(t.userId, t.courseId),
    index("enrollments_expires_idx").on(t.expiresAt),
  ],
);

export const videos = pgTable(
  "videos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    provider: videoProvider("provider").notNull(),
    providerVideoId: text("provider_video_id").notNull(),
    durationSec: integer("duration_sec"),
    position: integer("position").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(false),
    /** Admin kill switch: blocks playback instantly, independent of publishing. */
    isDisabled: boolean("is_disabled").notNull().default(false),
    ...timestamps,
  },
  (t) => [index("videos_course_idx").on(t.courseId, t.position)],
);

/* ------------------------------------------------------------------ */
/* Tests                                                                */
/* ------------------------------------------------------------------ */

export const tests = pgTable(
  "tests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    instructions: text("instructions").notNull().default(""),
    durationSec: integer("duration_sec").notNull(),
    /** 0 = unlimited */
    maxAttempts: integer("max_attempts").notNull().default(1),
    /** Percentage of a question's marks deducted for a wrong answer (0–100). */
    negativePercent: integer("negative_percent").notNull().default(0),
    passPercent: integer("pass_percent").notNull().default(40),
    resultMode: resultMode("result_mode").notNull().default("SCORE_ONLY"),
    shuffleQuestions: boolean("shuffle_questions").notNull().default(false),
    shuffleOptions: boolean("shuffle_options").notNull().default(false),
    availableFrom: timestamp("available_from", { withTimezone: true }),
    availableUntil: timestamp("available_until", { withTimezone: true }),
    position: integer("position").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(false),
    ...timestamps,
  },
  (t) => [index("tests_course_idx").on(t.courseId, t.position)],
);

export type QuestionOption = { id: string; text: string };

export const questions = pgTable(
  "questions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    text: text("text").notNull(),
    imageUrl: text("image_url"),
    options: jsonb("options").$type<QuestionOption[]>().notNull(),
    correctOptionId: text("correct_option_id").notNull(),
    marks: integer("marks").notNull().default(1),
    explanation: text("explanation"),
    ...timestamps,
  },
  (t) => [index("questions_test_idx").on(t.testId, t.position)],
);

export const attempts = pgTable(
  "attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    testId: uuid("test_id")
      .notNull()
      .references(() => tests.id, { onDelete: "cascade" }),
    attemptNumber: integer("attempt_number").notNull(),
    status: attemptStatus("status").notNull().default("IN_PROGRESS"),
    /**
     * Set to `${userId}:${testId}` while IN_PROGRESS and cleared on submit.
     * The unique index guarantees at most one open attempt per student per test.
     */
    activeLock: text("active_lock"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    questionOrder: jsonb("question_order").$type<string[]>().notNull(),
    optionOrder: jsonb("option_order").$type<Record<string, string[]>>().notNull(),
    answers: jsonb("answers").$type<Record<string, string>>().notNull().default({}),
    score: numeric("score", { precision: 10, scale: 2, mode: "number" }),
    maxScore: integer("max_score"),
    correctCount: integer("correct_count"),
    wrongCount: integer("wrong_count"),
    unansweredCount: integer("unanswered_count"),
  },
  (t) => [
    uniqueIndex("attempts_active_lock_uq").on(t.activeLock),
    uniqueIndex("attempts_user_test_number_uq").on(t.userId, t.testId, t.attemptNumber),
    index("attempts_test_idx").on(t.testId, t.submittedAt),
    index("attempts_open_deadline_idx").on(t.deadlineAt).where(sql`${t.status} = 'IN_PROGRESS'`),
  ],
);

/* ------------------------------------------------------------------ */
/* Audit / activity                                                     */
/* ------------------------------------------------------------------ */

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    subjectUserId: uuid("subject_user_id").references(() => users.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_created_idx").on(t.createdAt),
    index("audit_subject_idx").on(t.subjectUserId, t.createdAt),
    index("audit_action_idx").on(t.action, t.createdAt),
  ],
);

export type User = typeof users.$inferSelect;
export type Course = typeof courses.$inferSelect;
export type Video = typeof videos.$inferSelect;
export type Test = typeof tests.$inferSelect;
export type Question = typeof questions.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
