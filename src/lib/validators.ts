import { z } from "zod";

const trimmed = (max: number) => z.string().trim().max(max);
const uuid = z.uuid("Invalid id");
const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("false"), z.literal(""), z.boolean()])
  .optional()
  .transform((v) => v === true || v === "on" || v === "true");
/**
 * Parses admin-entered dates as Indian Standard Time.
 *  - "YYYY-MM-DDTHH:mm" (datetime-local) → that minute in IST
 *  - "YYYY-MM-DD" (date) → start of that day, or end of that day when `endOfDay` is set
 */
const istDate = (endOfDay = false) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      let d: Date;
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) d = new Date(`${v}:00+05:30`);
      else if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
        d = new Date(`${v}T00:00:00+05:30`);
        if (endOfDay) d = new Date(d.getTime() + 24 * 60 * 60 * 1000);
      } else d = new Date(NaN);
      if (Number.isNaN(d.getTime())) {
        ctx.addIssue({ code: "custom", message: "Enter a valid date" });
        return z.NEVER;
      }
      return d;
    });
const optionalDate = istDate();

export const emailSchema = z.email("Enter a valid email address").max(320).transform((s) => s.trim().toLowerCase());

export const deviceRequestSchema = z.object({
  reason: trimmed(500).min(5, "Tell your institute briefly why you're changing device (at least 5 characters)."),
});

export const blockUserSchema = z.object({
  userId: uuid,
  reason: trimmed(300).optional().default(""),
});

export const grantAccessSchema = z
  .object({
    email: emailSchema,
    name: trimmed(120).optional().default(""),
    courseId: uuid,
    startsAt: istDate(),
    expiresAt: istDate(true),
    note: trimmed(300).optional().default(""),
  })
  .transform((v, ctx) => {
    if (!v.expiresAt) {
      ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Choose when access should end" });
      return z.NEVER;
    }
    const startsAt = v.startsAt ?? new Date();
    if (v.expiresAt <= startsAt) {
      ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "Access must end after it starts" });
      return z.NEVER;
    }
    return { ...v, startsAt, expiresAt: v.expiresAt };
  });

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug is too short")
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only");

export const courseSchema = z.object({
  id: uuid.optional(),
  title: trimmed(160).min(2, "Give the course a title"),
  slug,
  description: trimmed(4000).optional().default(""),
  isPublished: checkbox,
});

export const videoSchema = z.object({
  id: uuid.optional(),
  courseId: uuid,
  title: trimmed(200).min(2, "Give the class a title"),
  description: trimmed(4000).optional().default(""),
  provider: z.enum(["BUNNY", "VDOCIPHER"]),
  providerVideoId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{4,64}$/, "Paste the video ID exactly as shown in your video library"),
  durationMin: z.coerce.number().int().min(0).max(1000).optional(),
  position: z.coerce.number().int().min(0).max(100000).default(0),
  isPublished: checkbox,
});

export const testSchema = z
  .object({
    id: uuid.optional(),
    courseId: uuid,
    title: trimmed(200).min(2, "Give the test a title"),
    instructions: trimmed(4000).optional().default(""),
    durationMin: z.coerce.number().int().min(1, "At least 1 minute").max(600, "At most 10 hours"),
    maxAttempts: z.coerce.number().int().min(0).max(100),
    negativePercent: z.coerce.number().int().min(0).max(100),
    passPercent: z.coerce.number().int().min(0).max(100),
    resultMode: z.enum(["SCORE_ONLY", "SCORE_AND_ANSWERS"]),
    shuffleQuestions: checkbox,
    shuffleOptions: checkbox,
    availableFrom: optionalDate,
    availableUntil: optionalDate,
    position: z.coerce.number().int().min(0).max(100000).default(0),
    isPublished: checkbox,
  })
  .refine((v) => !v.availableFrom || !v.availableUntil || v.availableUntil > v.availableFrom, {
    path: ["availableUntil"],
    message: "The closing time must be after the opening time",
  });

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;
export { OPTION_LETTERS };

const safeImageUrl = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    try {
      const u = new URL(v);
      if (u.protocol !== "https:") throw new Error();
      return u.toString();
    } catch {
      ctx.addIssue({ code: "custom", message: "Image link must be a full https:// URL" });
      return z.NEVER;
    }
  });

export const questionSchema = z
  .object({
    id: uuid.optional(),
    testId: uuid,
    text: trimmed(5000).min(1, "Write the question"),
    imageUrl: safeImageUrl,
    options: z.array(trimmed(1000)).max(6),
    correct: z.enum(OPTION_LETTERS),
    marks: z.coerce.number().int().min(1).max(100),
    explanation: trimmed(4000).optional().default(""),
    position: z.coerce.number().int().min(0).max(100000).default(0),
  })
  .transform((v, ctx) => {
    const filled = v.options.map((t, i) => ({ letter: OPTION_LETTERS[i]!, text: t })).filter((o) => o.text.length > 0);
    if (filled.length < 2) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least two options" });
      return z.NEVER;
    }
    if (!filled.some((o) => o.letter === v.correct)) {
      ctx.addIssue({ code: "custom", path: ["correct"], message: "The correct answer must be one of the filled options" });
      return z.NEVER;
    }
    return { ...v, filled };
  });

/** One CSV row → question. Columns: question, option_a … option_f, correct (A–F), marks, explanation, image_url */
export const csvQuestionRow = z.object({
  question: trimmed(5000).min(1, "question is empty"),
  option_a: trimmed(1000).optional().default(""),
  option_b: trimmed(1000).optional().default(""),
  option_c: trimmed(1000).optional().default(""),
  option_d: trimmed(1000).optional().default(""),
  option_e: trimmed(1000).optional().default(""),
  option_f: trimmed(1000).optional().default(""),
  correct: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.enum(OPTION_LETTERS, { message: "correct must be a letter A–F" })),
  marks: z.coerce.number().int().min(1).max(100).optional().default(1),
  explanation: trimmed(4000).optional().default(""),
  image_url: z.string().trim().optional().default(""),
});
