/**
 * Pure test-engine logic (no I/O) so it can be unit-tested exhaustively.
 */

export type ScorableQuestion = { id: string; marks: number; correctOptionId: string; optionIds: string[] };

export type QuestionOutcome = "correct" | "wrong" | "unanswered";

export type ScoreResult = {
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  unanswered: number;
  perQuestion: Record<string, QuestionOutcome>;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Scores answers against the key. Answers for unknown questions or options are ignored (treated as unanswered),
 * so a tampered client can never earn marks it shouldn't. Negative marking is a percentage of the question's marks.
 */
export function scoreAnswers(
  questions: ScorableQuestion[],
  answers: Record<string, string | undefined>,
  negativePercent: number,
): ScoreResult {
  const neg = Math.min(100, Math.max(0, negativePercent)) / 100;
  const result: ScoreResult = { score: 0, maxScore: 0, correct: 0, wrong: 0, unanswered: 0, perQuestion: {} };

  for (const q of questions) {
    result.maxScore += q.marks;
    const a = answers[q.id];
    if (!a || !q.optionIds.includes(a)) {
      result.unanswered += 1;
      result.perQuestion[q.id] = "unanswered";
    } else if (a === q.correctOptionId) {
      result.correct += 1;
      result.score += q.marks;
      result.perQuestion[q.id] = "correct";
    } else {
      result.wrong += 1;
      result.score -= q.marks * neg;
      result.perQuestion[q.id] = "wrong";
    }
  }
  result.score = round2(result.score);
  return result;
}

/** Fisher–Yates shuffle with an injectable random source (crypto in production, seeded in tests). */
export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function buildAttemptLayout(
  questions: { id: string; optionIds: string[] }[],
  opts: { shuffleQuestions: boolean; shuffleOptions: boolean },
  random: () => number,
) {
  const ordered = opts.shuffleQuestions ? shuffle(questions, random) : questions;
  const optionOrder: Record<string, string[]> = {};
  for (const q of ordered) optionOrder[q.id] = opts.shuffleOptions ? shuffle(q.optionIds, random) : [...q.optionIds];
  return { questionOrder: ordered.map((q) => q.id), optionOrder };
}

/** Grace window that absorbs network latency on the final autosave/submit after the timer hits zero. */
export const SUBMIT_GRACE_MS = 10_000;

export function isPastDeadline(deadline: Date, now = Date.now(), graceMs = SUBMIT_GRACE_MS) {
  return now > deadline.getTime() + graceMs;
}

export function percent(score: number, max: number) {
  return max > 0 ? Math.max(0, round2((score / max) * 100)) : 0;
}
