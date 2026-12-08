import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import Papa from "papaparse";
import { z } from "zod";
import { csvQuestionRow, OPTION_LETTERS, type courseSchema, type questionSchema, type testSchema, type videoSchema } from "@/lib/validators";
import { db } from "../db";
import { attempts, courses, enrollments, questions, tests, users, videos } from "../db/schema";
import { AppError } from "../errors";
import { audit } from "./audit";
import { finalizeExpiredFor } from "./tests";

type CourseInput = z.output<typeof courseSchema>;
type VideoInput = z.output<typeof videoSchema>;
type TestInput = z.output<typeof testSchema>;
type QuestionInput = z.output<typeof questionSchema>;

const isUnique = (e: unknown) =>
  (e as { code?: string }).code === "23505" || (e as { cause?: { code?: string } }).cause?.code === "23505";

/* ------------------------------------------------------------------ */
/* Courses                                                              */
/* ------------------------------------------------------------------ */

export async function listCourses() {
  return db
    .select({
      id: courses.id,
      title: courses.title,
      slug: courses.slug,
      isPublished: courses.isPublished,
      updatedAt: courses.updatedAt,
      videoCount: sql<number>`(select count(*)::int from videos v where v.course_id = ${courses.id})`,
      testCount: sql<number>`(select count(*)::int from tests t where t.course_id = ${courses.id})`,
      liveStudents: sql<number>`(select count(*)::int from enrollments e where e.course_id = ${courses.id} and e.status = 'ACTIVE' and e.starts_at <= now() and e.expires_at > now())`,
    })
    .from(courses)
    .orderBy(asc(courses.title));
}

export async function getCourseAdmin(courseId: string) {
  const [course] = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!course) throw new AppError("Course not found.", "NOT_FOUND");
  const [courseVideos, courseTests] = await Promise.all([
    db.select().from(videos).where(eq(videos.courseId, courseId)).orderBy(asc(videos.position), asc(videos.createdAt)),
    db
      .select({
        id: tests.id,
        title: tests.title,
        durationSec: tests.durationSec,
        isPublished: tests.isPublished,
        maxAttempts: tests.maxAttempts,
        questionCount: sql<number>`(select count(*)::int from questions q where q.test_id = ${tests.id})`,
        attemptCount: sql<number>`(select count(*)::int from attempts a where a.test_id = ${tests.id})`,
      })
      .from(tests)
      .where(eq(tests.courseId, courseId))
      .orderBy(asc(tests.position), asc(tests.createdAt)),
  ]);
  return { course, videos: courseVideos, tests: courseTests };
}

export async function saveCourse(adminId: string, input: CourseInput) {
  try {
    const values = { title: input.title, slug: input.slug, description: input.description, isPublished: input.isPublished };
    const [row] = input.id
      ? await db.update(courses).set(values).where(eq(courses.id, input.id)).returning({ id: courses.id })
      : await db.insert(courses).values(values).returning({ id: courses.id });
    if (!row) throw new AppError("Course not found.", "NOT_FOUND");
    await audit({ action: "course.saved", actorId: adminId, targetType: "course", targetId: row.id });
    return row.id;
  } catch (e) {
    if (isUnique(e)) throw new AppError("Another course already uses that slug.", "CONFLICT");
    throw e;
  }
}

export async function deleteCourse(adminId: string, courseId: string) {
  const [{ n }] = (await db.select({ n: count() }).from(enrollments).where(eq(enrollments.courseId, courseId))) as [{ n: number }];
  if (n > 0) throw new AppError("Students are enrolled in this course. Unpublish it instead of deleting.", "CONFLICT");
  await db.delete(courses).where(eq(courses.id, courseId));
  await audit({ action: "course.deleted", actorId: adminId, targetType: "course", targetId: courseId });
}

/* ------------------------------------------------------------------ */
/* Videos                                                               */
/* ------------------------------------------------------------------ */

export async function saveVideo(adminId: string, input: VideoInput) {
  const values = {
    courseId: input.courseId,
    title: input.title,
    description: input.description,
    provider: input.provider,
    providerVideoId: input.providerVideoId,
    durationSec: input.durationMin ? input.durationMin * 60 : null,
    position: input.position,
    isPublished: input.isPublished,
  };
  const [row] = input.id
    ? await db
        .update(videos)
        .set(values)
        .where(and(eq(videos.id, input.id), eq(videos.courseId, input.courseId)))
        .returning({ id: videos.id })
    : await db.insert(videos).values(values).returning({ id: videos.id });
  if (!row) throw new AppError("Class not found.", "NOT_FOUND");
  await audit({ action: "video.saved", actorId: adminId, targetType: "video", targetId: row.id });
  return row.id;
}

export async function setVideoDisabled(adminId: string, videoId: string, disabled: boolean) {
  const [row] = await db.update(videos).set({ isDisabled: disabled }).where(eq(videos.id, videoId)).returning({ id: videos.id });
  if (!row) throw new AppError("Class not found.", "NOT_FOUND");
  await audit({ action: disabled ? "video.disabled" : "video.enabled", actorId: adminId, targetType: "video", targetId: videoId });
}

export async function deleteVideo(adminId: string, videoId: string) {
  await db.delete(videos).where(eq(videos.id, videoId));
  await audit({ action: "video.deleted", actorId: adminId, targetType: "video", targetId: videoId });
}

/* ------------------------------------------------------------------ */
/* Tests & questions                                                    */
/* ------------------------------------------------------------------ */

export async function getTestAdmin(testId: string) {
  const [test] = await db.select().from(tests).where(eq(tests.id, testId)).limit(1);
  if (!test) throw new AppError("Test not found.", "NOT_FOUND");
  const [course] = await db.select({ id: courses.id, title: courses.title }).from(courses).where(eq(courses.id, test.courseId));
  const qs = await db
    .select()
    .from(questions)
    .where(eq(questions.testId, testId))
    .orderBy(asc(questions.position), asc(questions.createdAt));
  return { test, course: course!, questions: qs };
}

export async function saveTest(adminId: string, input: TestInput) {
  const values = {
    courseId: input.courseId,
    title: input.title,
    instructions: input.instructions,
    durationSec: input.durationMin * 60,
    maxAttempts: input.maxAttempts,
    negativePercent: input.negativePercent,
    passPercent: input.passPercent,
    resultMode: input.resultMode,
    shuffleQuestions: input.shuffleQuestions,
    shuffleOptions: input.shuffleOptions,
    availableFrom: input.availableFrom,
    availableUntil: input.availableUntil,
    position: input.position,
    isPublished: input.isPublished,
  };
  const [row] = input.id
    ? await db
        .update(tests)
        .set(values)
        .where(and(eq(tests.id, input.id), eq(tests.courseId, input.courseId)))
        .returning({ id: tests.id })
    : await db.insert(tests).values(values).returning({ id: tests.id });
  if (!row) throw new AppError("Test not found.", "NOT_FOUND");
  await audit({ action: "test.saved", actorId: adminId, targetType: "test", targetId: row.id });
  return row.id;
}

export async function deleteTest(adminId: string, testId: string) {
  const [t] = await db.delete(tests).where(eq(tests.id, testId)).returning({ courseId: tests.courseId });
  await audit({ action: "test.deleted", actorId: adminId, targetType: "test", targetId: testId });
  return t?.courseId;
}

function toOptions(filled: { letter: string; text: string }[]) {
  // Stable random ids so option order can be shuffled per attempt without leaking which letter is correct.
  const opts = filled.map((o) => ({ id: randomUUID().slice(0, 8), letter: o.letter, text: o.text }));
  return opts;
}

export async function saveQuestion(adminId: string, input: QuestionInput) {
  let options = toOptions(input.filled);
  let correct = options.find((o) => o.letter === input.correct)!.id;

  if (input.id) {
    // Preserve option ids on edit so in-flight attempts keep their saved answers.
    const [existing] = await db.select().from(questions).where(and(eq(questions.id, input.id), eq(questions.testId, input.testId)));
    if (!existing) throw new AppError("Question not found.", "NOT_FOUND");
    options = input.filled.map((o, i) => ({ id: existing.options[i]?.id ?? randomUUID().slice(0, 8), letter: o.letter, text: o.text }));
    correct = options.find((o) => o.letter === input.correct)!.id;
  }

  const values = {
    testId: input.testId,
    text: input.text,
    imageUrl: input.imageUrl,
    options: options.map(({ id, text }) => ({ id, text })),
    correctOptionId: correct,
    marks: input.marks,
    explanation: input.explanation || null,
    position: input.position,
  };
  const [row] = input.id
    ? await db.update(questions).set(values).where(eq(questions.id, input.id)).returning({ id: questions.id })
    : await db.insert(questions).values(values).returning({ id: questions.id });
  await audit({ action: "question.saved", actorId: adminId, targetType: "question", targetId: row!.id });
  return row!.id;
}

export async function deleteQuestion(adminId: string, questionId: string) {
  await db.delete(questions).where(eq(questions.id, questionId));
  await audit({ action: "question.deleted", actorId: adminId, targetType: "question", targetId: questionId });
}

export type CsvImportResult = { imported: number; errors: { row: number; message: string }[] };

/** Bulk import. All-or-nothing: if any row is invalid, nothing is written and every problem is reported. */
export async function importQuestionsCsv(adminId: string, testId: string, csv: string): Promise<CsvImportResult> {
  if (csv.length > 2_000_000) throw new AppError("That file is too large (2 MB max).");
  const [test] = await db.select({ id: tests.id }).from(tests).where(eq(tests.id, testId));
  if (!test) throw new AppError("Test not found.", "NOT_FOUND");

  const parsed = Papa.parse<Record<string, string>>(csv.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, "_"),
  });
  if (!parsed.meta.fields?.includes("question") || !parsed.meta.fields.includes("correct")) {
    throw new AppError("The CSV needs at least the columns: question, option_a, option_b, correct.");
  }
  if (parsed.data.length > 1000) throw new AppError("Import up to 1000 questions at a time.");

  const errors: CsvImportResult["errors"] = [];
  const rows: (typeof questions.$inferInsert)[] = [];
  const [{ maxPos }] = (await db
    .select({ maxPos: sql<number>`coalesce(max(${questions.position}), 0)::int` })
    .from(questions)
    .where(eq(questions.testId, testId))) as [{ maxPos: number }];

  parsed.data.forEach((raw, i) => {
    const rowNo = i + 2; // header is row 1
    const r = csvQuestionRow.safeParse(raw);
    if (!r.success) {
      errors.push({ row: rowNo, message: r.error.issues.map((x) => x.message).join("; ") });
      return;
    }
    const v = r.data;
    const texts = [v.option_a, v.option_b, v.option_c, v.option_d, v.option_e, v.option_f];
    const filled = texts.map((t, idx) => ({ letter: OPTION_LETTERS[idx]!, text: t })).filter((o) => o.text);
    if (filled.length < 2) return void errors.push({ row: rowNo, message: "needs at least two options" });
    const opts = toOptions(filled);
    const correct = opts.find((o) => o.letter === v.correct);
    if (!correct) return void errors.push({ row: rowNo, message: `correct answer ${v.correct} has no option text` });
    let imageUrl: string | null = null;
    if (v.image_url) {
      try {
        const u = new URL(v.image_url);
        if (u.protocol !== "https:") throw new Error();
        imageUrl = u.toString();
      } catch {
        return void errors.push({ row: rowNo, message: "image_url must be an https:// link" });
      }
    }
    rows.push({
      testId,
      text: v.question,
      imageUrl,
      options: opts.map(({ id, text }) => ({ id, text })),
      correctOptionId: correct.id,
      marks: v.marks,
      explanation: v.explanation || null,
      position: maxPos + rows.length + 1,
    });
  });

  if (parsed.errors.length) {
    for (const pe of parsed.errors.slice(0, 20)) errors.push({ row: (pe.row ?? 0) + 2, message: pe.message });
  }
  if (errors.length) return { imported: 0, errors: errors.slice(0, 50) };
  if (!rows.length) throw new AppError("The file has no question rows.");

  await db.transaction(async (tx) => {
    for (let i = 0; i < rows.length; i += 200) await tx.insert(questions).values(rows.slice(i, i + 200));
  });
  await audit({ action: "questions.imported", actorId: adminId, targetType: "test", targetId: testId, meta: { count: rows.length } });
  return { imported: rows.length, errors: [] };
}

export async function getTestResults(testId: string) {
  await finalizeExpiredFor({ testId });
  return db
    .select({
      id: attempts.id,
      userId: users.id,
      email: users.email,
      name: users.name,
      attemptNumber: attempts.attemptNumber,
      status: attempts.status,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
      score: attempts.score,
      maxScore: attempts.maxScore,
      correct: attempts.correctCount,
      wrong: attempts.wrongCount,
      unanswered: attempts.unansweredCount,
    })
    .from(attempts)
    .innerJoin(users, eq(users.id, attempts.userId))
    .where(eq(attempts.testId, testId))
    .orderBy(desc(attempts.score), asc(attempts.submittedAt))
    .limit(1000);
}
