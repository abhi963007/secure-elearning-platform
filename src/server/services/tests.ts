import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { buildAttemptLayout, scoreAnswers, SUBMIT_GRACE_MS, percent } from "@/lib/scoring";
import { db, type Tx } from "../db";
import { attempts, courses, questions, tests } from "../db/schema";
import { AppError } from "../errors";
import { enforceRateLimit } from "../security/rate-limit";
import { assertCourseAccess } from "./access";
import { audit } from "./audit";

const cryptoRandom = () => randomInt(0, 2 ** 32) / 2 ** 32;
const GRACE_SQL = sql.raw(`interval '${Math.round(SUBMIT_GRACE_MS / 1000)} seconds'`);

/* ------------------------------------------------------------------ */
/* Finalisation                                                         */
/* ------------------------------------------------------------------ */

/** Scores and closes an attempt exactly once (row-locked, idempotent). */
async function finalizeAttempt(tx: Tx, attemptId: string, mode: "manual" | "auto") {
  const [a] = await tx.select().from(attempts).where(eq(attempts.id, attemptId)).limit(1).for("update");
  if (!a || a.status !== "IN_PROGRESS") return a;

  const [test] = await tx
    .select({ negativePercent: tests.negativePercent })
    .from(tests)
    .where(eq(tests.id, a.testId))
    .limit(1);
  const qs = a.questionOrder.length
    ? await tx
        .select({ id: questions.id, marks: questions.marks, correctOptionId: questions.correctOptionId, options: questions.options })
        .from(questions)
        .where(inArray(questions.id, a.questionOrder))
    : [];

  const result = scoreAnswers(
    qs.map((q) => ({ id: q.id, marks: q.marks, correctOptionId: q.correctOptionId, optionIds: q.options.map((o) => o.id) })),
    a.answers,
    test?.negativePercent ?? 0,
  );

  const now = new Date();
  const [updated] = await tx
    .update(attempts)
    .set({
      status: mode === "auto" ? "AUTO_SUBMITTED" : "SUBMITTED",
      activeLock: null,
      submittedAt: mode === "auto" && a.deadlineAt < now ? a.deadlineAt : now,
      score: result.score,
      maxScore: result.maxScore,
      correctCount: result.correct,
      wrongCount: result.wrong,
      unansweredCount: result.unanswered,
    })
    .where(eq(attempts.id, a.id))
    .returning();
  return updated;
}

/** Closes any of the given student's attempts whose timer has run out (lazy, on read). */
export async function finalizeExpiredFor(filter: { userId?: string; testId?: string }) {
  const conds = [eq(attempts.status, "IN_PROGRESS"), lt(sql`${attempts.deadlineAt} + ${GRACE_SQL}`, sql`now()`)];
  if (filter.userId) conds.push(eq(attempts.userId, filter.userId));
  if (filter.testId) conds.push(eq(attempts.testId, filter.testId));
  const expired = await db.select({ id: attempts.id }).from(attempts).where(and(...conds)).limit(500);
  for (const { id } of expired) {
    await db.transaction((tx) => finalizeAttempt(tx, id, "auto"));
  }
}

/* ------------------------------------------------------------------ */
/* Student flows                                                        */
/* ------------------------------------------------------------------ */

async function loadPublishedTest(testId: string) {
  const [test] = await db
    .select({
      test: tests,
      courseTitle: courses.title,
      questionCount: sql<number>`(select count(*)::int from questions q where q.test_id = ${tests.id})`,
      totalMarks: sql<number>`(select coalesce(sum(q.marks),0)::int from questions q where q.test_id = ${tests.id})`,
    })
    .from(tests)
    .innerJoin(courses, eq(courses.id, tests.courseId))
    .where(and(eq(tests.id, testId), eq(tests.isPublished, true)))
    .limit(1);
  if (!test) throw new AppError("This test is not available.", "NOT_FOUND");
  return test;
}

function availability(test: typeof tests.$inferSelect) {
  const now = Date.now();
  if (test.availableFrom && test.availableFrom.getTime() > now) return "not_yet" as const;
  if (test.availableUntil && test.availableUntil.getTime() <= now) return "closed" as const;
  return "open" as const;
}

export async function getTestIntro(userId: string, testId: string) {
  const { test, courseTitle, questionCount, totalMarks } = await loadPublishedTest(testId);
  await assertCourseAccess(userId, test.courseId);
  await finalizeExpiredFor({ userId, testId });

  const mine = await db
    .select({
      id: attempts.id,
      attemptNumber: attempts.attemptNumber,
      status: attempts.status,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
      deadlineAt: attempts.deadlineAt,
      score: attempts.score,
      maxScore: attempts.maxScore,
    })
    .from(attempts)
    .where(and(eq(attempts.userId, userId), eq(attempts.testId, testId)))
    .orderBy(desc(attempts.attemptNumber));

  const open = mine.find((a) => a.status === "IN_PROGRESS") ?? null;
  const used = mine.length;
  const window = availability(test);
  const attemptsLeft = test.maxAttempts === 0 ? Infinity : Math.max(0, test.maxAttempts - used);
  let blockedReason: string | null = null;
  if (!open) {
    if (questionCount === 0) blockedReason = "This test has no questions yet.";
    else if (window === "not_yet") blockedReason = "This test hasn't opened yet.";
    else if (window === "closed") blockedReason = "This test is closed.";
    else if (attemptsLeft <= 0) blockedReason = "You have used all your attempts for this test.";
  }

  return {
    test: {
      id: test.id,
      courseId: test.courseId,
      title: test.title,
      instructions: test.instructions,
      durationSec: test.durationSec,
      maxAttempts: test.maxAttempts,
      negativePercent: test.negativePercent,
      passPercent: test.passPercent,
      availableFrom: test.availableFrom,
      availableUntil: test.availableUntil,
    },
    courseTitle,
    questionCount,
    totalMarks,
    attempts: mine,
    openAttemptId: open?.id ?? null,
    attemptsLeft: Number.isFinite(attemptsLeft) ? attemptsLeft : null,
    blockedReason,
  };
}

/** Starts (or resumes) an attempt. Resuming never resets the timer. */
export async function startAttempt(userId: string, testId: string): Promise<string> {
  await enforceRateLimit(`attempt:start:${userId}`, 10, 60);
  const intro = await getTestIntro(userId, testId);
  if (intro.openAttemptId) return intro.openAttemptId;
  if (intro.blockedReason) throw new AppError(intro.blockedReason, "FORBIDDEN");

  const { test } = await loadPublishedTest(testId);
  const qs = await db
    .select({ id: questions.id, options: questions.options })
    .from(questions)
    .where(eq(questions.testId, testId))
    .orderBy(asc(questions.position), asc(questions.createdAt));
  const layout = buildAttemptLayout(
    qs.map((q) => ({ id: q.id, optionIds: q.options.map((o) => o.id) })),
    { shuffleQuestions: test.shuffleQuestions, shuffleOptions: test.shuffleOptions },
    cryptoRandom,
  );

  try {
    const created = await db.transaction(async (tx) => {
      const [{ n }] = (await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(attempts)
        .where(and(eq(attempts.userId, userId), eq(attempts.testId, testId)))) as [{ n: number }];
      if (test.maxAttempts > 0 && n >= test.maxAttempts) {
        throw new AppError("You have used all your attempts for this test.", "FORBIDDEN");
      }
      // Deadline is computed by the database clock — the client never decides how long it has.
      const [row] = await tx
        .insert(attempts)
        .values({
          userId,
          testId,
          attemptNumber: n + 1,
          activeLock: `${userId}:${testId}`,
          deadlineAt: sql`now() + make_interval(secs => ${test.durationSec})`,
          questionOrder: layout.questionOrder,
          optionOrder: layout.optionOrder,
          answers: {},
        })
        .returning({ id: attempts.id });
      return row!.id;
    });
    await audit({ action: "attempt.started", actorId: userId, subjectUserId: userId, targetType: "test", targetId: testId });
    return created;
  } catch (e) {
    // Double-click / two tabs: the unique active_lock means another request already opened it.
    const code = (e as { code?: string; cause?: { code?: string } }).code ?? (e as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") {
      const [open] = await db
        .select({ id: attempts.id })
        .from(attempts)
        .where(eq(attempts.activeLock, `${userId}:${testId}`))
        .limit(1);
      if (open) return open.id;
    }
    throw e;
  }
}

async function loadOwnAttempt(userId: string, attemptId: string) {
  const [a] = await db
    .select()
    .from(attempts)
    .where(and(eq(attempts.id, attemptId), eq(attempts.userId, userId)))
    .limit(1);
  if (!a) throw new AppError("Attempt not found.", "NOT_FOUND");
  return a;
}

/** Question sheet for an open attempt. The answer key is never included. */
export async function getAttemptSheet(userId: string, attemptId: string) {
  let a = await loadOwnAttempt(userId, attemptId);
  const { test } = await loadPublishedTest(a.testId);
  await assertCourseAccess(userId, test.courseId);

  if (a.status === "IN_PROGRESS" && Date.now() > a.deadlineAt.getTime() + SUBMIT_GRACE_MS) {
    a = (await db.transaction((tx) => finalizeAttempt(tx, a.id, "auto")))!;
  }
  if (a.status !== "IN_PROGRESS") return { finished: true as const, attemptId: a.id };

  const rows = await db
    .select({ id: questions.id, text: questions.text, imageUrl: questions.imageUrl, options: questions.options, marks: questions.marks })
    .from(questions)
    .where(inArray(questions.id, a.questionOrder));
  const byId = new Map(rows.map((r) => [r.id, r]));

  const sheet = a.questionOrder
    .map((qid) => byId.get(qid))
    .filter((q): q is NonNullable<typeof q> => Boolean(q))
    .map((q) => {
      const order = a.optionOrder[q.id] ?? q.options.map((o) => o.id);
      const optMap = new Map(q.options.map((o) => [o.id, o]));
      return {
        id: q.id,
        text: q.text,
        imageUrl: q.imageUrl,
        marks: q.marks,
        options: order.map((oid) => optMap.get(oid)).filter((o): o is NonNullable<typeof o> => Boolean(o)),
      };
    });

  return {
    finished: false as const,
    attemptId: a.id,
    testId: test.id,
    title: test.title,
    negativePercent: test.negativePercent,
    deadlineAt: a.deadlineAt.toISOString(),
    serverNow: new Date().toISOString(),
    answers: a.answers,
    questions: sheet,
  };
}

export async function saveAnswer(userId: string, attemptId: string, questionId: string, optionId: string | null) {
  await enforceRateLimit(`attempt:save:${userId}`, 240, 60);
  const a = await loadOwnAttempt(userId, attemptId);
  if (!a.questionOrder.includes(questionId)) throw new AppError("That question is not part of this test.");
  if (optionId !== null && !(a.optionOrder[questionId] ?? []).includes(optionId)) {
    throw new AppError("That option is not valid for this question.");
  }

  const patch =
    optionId === null
      ? sql`${attempts.answers} - ${questionId}::text`
      : sql`${attempts.answers} || jsonb_build_object(${questionId}::text, ${optionId}::text)`;

  const updated = await db
    .update(attempts)
    .set({ answers: patch })
    .where(
      and(
        eq(attempts.id, attemptId),
        eq(attempts.userId, userId),
        eq(attempts.status, "IN_PROGRESS"),
        sql`${attempts.deadlineAt} + ${GRACE_SQL} > now()`,
      ),
    )
    .returning({ id: attempts.id });

  if (updated.length === 0) {
    await db.transaction((tx) => finalizeAttempt(tx, attemptId, "auto"));
    return { closed: true as const };
  }
  return { closed: false as const };
}

export async function submitAttempt(userId: string, attemptId: string) {
  const a = await loadOwnAttempt(userId, attemptId);
  const late = Date.now() > a.deadlineAt.getTime() + SUBMIT_GRACE_MS;
  const done = await db.transaction((tx) => finalizeAttempt(tx, a.id, late ? "auto" : "manual"));
  if (a.status === "IN_PROGRESS") {
    await audit({
      action: "attempt.submitted",
      actorId: userId,
      subjectUserId: userId,
      targetType: "attempt",
      targetId: a.id,
      meta: { score: done?.score, max: done?.maxScore, auto: late },
    });
  }
  return done;
}

export async function getAttemptResult(userId: string, attemptId: string) {
  let a = await loadOwnAttempt(userId, attemptId);
  if (a.status === "IN_PROGRESS") {
    if (Date.now() <= a.deadlineAt.getTime() + SUBMIT_GRACE_MS) return { pending: true as const, attemptId: a.id };
    a = (await db.transaction((tx) => finalizeAttempt(tx, a.id, "auto")))!;
  }
  const [test] = await db.select().from(tests).where(eq(tests.id, a.testId)).limit(1);
  if (!test) throw new AppError("Test not found.", "NOT_FOUND");

  const score = a.score ?? 0;
  const max = a.maxScore ?? 0;
  const pct = percent(score, max);
  let review: {
    id: string;
    text: string;
    imageUrl: string | null;
    marks: number;
    options: { id: string; text: string }[];
    chosen: string | null;
    correct: string;
    explanation: string | null;
  }[] = [];

  if (test.resultMode === "SCORE_AND_ANSWERS") {
    const rows = await db.select().from(questions).where(inArray(questions.id, a.questionOrder));
    const byId = new Map(rows.map((r) => [r.id, r]));
    review = a.questionOrder
      .map((qid) => byId.get(qid))
      .filter((q): q is NonNullable<typeof q> => Boolean(q))
      .map((q) => ({
        id: q.id,
        text: q.text,
        imageUrl: q.imageUrl,
        marks: q.marks,
        options: (a.optionOrder[q.id] ?? q.options.map((o) => o.id))
          .map((oid) => q.options.find((o) => o.id === oid))
          .filter((o): o is NonNullable<typeof o> => Boolean(o)),
        chosen: a.answers[q.id] ?? null,
        correct: q.correctOptionId,
        explanation: q.explanation,
      }));
  }

  return {
    pending: false as const,
    attemptId: a.id,
    testId: test.id,
    courseId: test.courseId,
    title: test.title,
    status: a.status,
    attemptNumber: a.attemptNumber,
    submittedAt: a.submittedAt,
    score,
    maxScore: max,
    percent: pct,
    passed: pct >= test.passPercent,
    passPercent: test.passPercent,
    correct: a.correctCount ?? 0,
    wrong: a.wrongCount ?? 0,
    unanswered: a.unansweredCount ?? 0,
    negativePercent: test.negativePercent,
    review,
  };
}
