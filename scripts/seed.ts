/**
 * Demo data for local development: one course, two classes, one test with questions.
 * Usage: npm run db:seed  (refuses to run when NODE_ENV=production)
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import pg from "pg";
import * as schema from "../src/server/db/schema";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed a production database.");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema, casing: "snake_case" });
const { courses, videos, tests, questions } = schema;

const opt = (...texts: string[]) => texts.map((text) => ({ id: randomUUID().slice(0, 8), text }));

async function main() {
  const slug = "demo-physics-xii";
  const existing = await db.select().from(courses).where(eq(courses.slug, slug));
  if (existing.length) {
    console.log("Demo data already present.");
    return;
  }
  const [course] = await db
    .insert(courses)
    .values({
      slug,
      title: "Class XII Physics — Full Course",
      description: "Recorded lessons and chapter tests for the board exam.",
      isPublished: true,
    })
    .returning();

  await db.insert(videos).values([
    { courseId: course!.id, title: "Electric charges and fields", provider: "BUNNY", providerVideoId: "demo-video-0001", durationSec: 2700, position: 1, isPublished: true },
    { courseId: course!.id, title: "Electrostatic potential", provider: "BUNNY", providerVideoId: "demo-video-0002", durationSec: 3120, position: 2, isPublished: true },
  ]);

  const [test] = await db
    .insert(tests)
    .values({
      courseId: course!.id,
      title: "Chapter 1 — Electric charges",
      instructions: "Answer all questions. Use the answer sheet to jump between questions.",
      durationSec: 10 * 60,
      maxAttempts: 3,
      negativePercent: 25,
      passPercent: 40,
      resultMode: "SCORE_AND_ANSWERS",
      isPublished: true,
    })
    .returning();

  const qs = [
    { text: "The SI unit of electric charge is", o: opt("Ampere", "Coulomb", "Volt", "Ohm"), c: 1, e: "Charge is measured in coulombs (C)." },
    { text: "Like charges", o: opt("attract", "repel", "neither attract nor repel", "cancel"), c: 1, e: "Like charges repel; unlike charges attract." },
    { text: "Coulomb's law force varies with distance r as", o: opt("1/r", "r²", "1/r²", "r"), c: 2, e: "F ∝ q₁q₂ / r²." },
    { text: "Electric field lines start on", o: opt("negative charges", "positive charges", "neutral bodies", "magnets"), c: 1, e: null },
    { text: "The charge on an electron is approximately", o: opt("1.6 × 10⁻¹⁹ C", "−1.6 × 10⁻¹⁹ C", "9.1 × 10⁻³¹ C", "−9.1 × 10⁻³¹ C"), c: 1, e: null },
  ];
  await db.insert(questions).values(
    qs.map((q, i) => ({ testId: test!.id, text: q.text, options: q.o, correctOptionId: q.o[q.c]!.id, marks: 1, explanation: q.e, position: i + 1 })),
  );
  console.log("Seeded demo course:", course!.title);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
