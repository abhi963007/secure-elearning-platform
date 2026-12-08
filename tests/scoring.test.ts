import { describe, expect, it } from "vitest";
import { buildAttemptLayout, isPastDeadline, percent, scoreAnswers, shuffle } from "@/lib/scoring";

const q = (id: string, correct: string, marks = 1) => ({ id, marks, correctOptionId: correct, optionIds: ["a", "b", "c", "d"] });

describe("scoreAnswers", () => {
  const questions = [q("q1", "a", 2), q("q2", "b"), q("q3", "c"), q("q4", "d", 4)];

  it("awards marks for correct answers and counts unanswered", () => {
    const r = scoreAnswers(questions, { q1: "a", q2: "b" }, 0);
    expect(r).toMatchObject({ score: 3, maxScore: 8, correct: 2, wrong: 0, unanswered: 2 });
  });

  it("applies negative marking as a percentage of the question's marks", () => {
    const r = scoreAnswers(questions, { q1: "a", q2: "a", q4: "a" }, 25);
    // +2, -0.25, -1
    expect(r.score).toBe(0.75);
    expect(r.wrong).toBe(2);
  });

  it("can go below zero with heavy negative marking", () => {
    expect(scoreAnswers(questions, { q4: "a" }, 100).score).toBe(-4);
  });

  it("ignores answers to unknown questions or options (tamper-proof)", () => {
    const r = scoreAnswers(questions, { q1: "zzz", qX: "a" } as Record<string, string>, 50);
    expect(r).toMatchObject({ score: 0, correct: 0, wrong: 0, unanswered: 4 });
  });

  it("clamps negative percentage", () => {
    expect(scoreAnswers(questions, { q2: "a" }, 500).score).toBe(-1);
    expect(scoreAnswers(questions, { q2: "a" }, -20).score).toBe(0);
  });
});

describe("layout", () => {
  it("shuffle is a permutation", () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    const s = shuffle(items, Math.random);
    expect([...s].sort((a, b) => a - b)).toEqual(items);
  });

  it("keeps order when shuffling is off", () => {
    const qs = [{ id: "1", optionIds: ["a", "b"] }, { id: "2", optionIds: ["c", "d"] }];
    const l = buildAttemptLayout(qs, { shuffleQuestions: false, shuffleOptions: false }, Math.random);
    expect(l.questionOrder).toEqual(["1", "2"]);
    expect(l.optionOrder).toEqual({ "1": ["a", "b"], "2": ["c", "d"] });
  });
});

describe("deadline & percent", () => {
  it("respects the grace window", () => {
    const d = new Date(1_000_000);
    expect(isPastDeadline(d, 1_000_000 + 5_000, 10_000)).toBe(false);
    expect(isPastDeadline(d, 1_000_000 + 10_001, 10_000)).toBe(true);
  });
  it("percent never negative", () => {
    expect(percent(-2, 10)).toBe(0);
    expect(percent(7, 8)).toBe(87.5);
    expect(percent(1, 0)).toBe(0);
  });
});
