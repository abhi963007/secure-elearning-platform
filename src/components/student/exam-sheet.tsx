"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Bookmark, CloudOff, Check, Loader2 } from "lucide-react";
import { formatClock } from "@/lib/format";
import { saveAnswerAction, submitAttemptAction } from "@/server/actions/student";
import { Watermark } from "../protection/watermark";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";

type Question = { id: string; text: string; imageUrl: string | null; marks: number; options: { id: string; text: string }[] };

export type Sheet = {
  attemptId: string;
  title: string;
  negativePercent: number;
  deadlineAt: string;
  serverNow: string;
  answers: Record<string, string>;
  questions: Question[];
};

type SaveState = "idle" | "saving" | "saved" | "offline";
const LETTERS = ["A", "B", "C", "D", "E", "F"];

export function ExamSheet({ sheet, viewer }: { sheet: Sheet; viewer: { name: string; email: string } }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Record<string, string>>(sheet.answers);
  const [current, setCurrent] = useState(0);
  const [review, setReview] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [confirming, setConfirming] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Clock: trust the server's deadline, correct for the device's clock skew.
  const [skew] = useState(() => new Date(sheet.serverNow).getTime() - Date.now());
  const deadline = useMemo(() => new Date(sheet.deadlineAt).getTime(), [sheet.deadlineAt]);
  const [remaining, setRemaining] = useState(() => deadline - (Date.now() + skew));

  // Save queue: latest choice per question wins; failed saves retry with backoff.
  const pendingRef = useRef(new Map<string, string | null>());
  const flushing = useRef(false);
  const submittedRef = useRef(false);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    let delay = 1000;
    try {
      while (pendingRef.current.size) {
        const [qid, opt] = pendingRef.current.entries().next().value as [string, string | null];
        setSaveState("saving");
        const r = await saveAnswerAction(sheet.attemptId, qid, opt).catch(() => null);
        if (r && r.ok) {
          if (pendingRef.current.get(qid) === opt) pendingRef.current.delete(qid);
          delay = 1000;
          if (r.data.closed) {
            submittedRef.current = true;
            router.replace(`/attempts/${sheet.attemptId}/result`);
            return;
          }
        } else if (r && !r.ok) {
          // A rejected save (e.g. session ended) won't succeed on retry.
          pendingRef.current.delete(qid);
          setSubmitError(r.error);
        } else {
          setSaveState("offline");
          await new Promise((res) => setTimeout(res, delay));
          delay = Math.min(delay * 2, 15000);
        }
      }
      setSaveState("saved");
    } finally {
      flushing.current = false;
    }
  }, [router, sheet.attemptId]);

  const choose = (qid: string, optionId: string | null) => {
    setAnswers((prev) => {
      const next = { ...prev };
      if (optionId === null) delete next[qid];
      else next[qid] = optionId;
      return next;
    });
    pendingRef.current.set(qid, optionId);
    void flush();
  };

  const submit = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    startSubmit(async () => {
      // Give queued answers one chance to land before closing the attempt.
      if (pendingRef.current.size) await flush();
      const r = await submitAttemptAction(sheet.attemptId);
      if (r && !r.ok) {
        submittedRef.current = false;
        setSubmitError(r.error);
      }
    });
  }, [flush, sheet.attemptId]);

  useEffect(() => {
    const t = setInterval(() => {
      const left = deadline - (Date.now() + skew);
      setRemaining(left);
      if (left <= 0) submit();
    }, 250);
    return () => clearInterval(t);
  }, [deadline, skew, submit]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current && pendingRef.current.size) e.preventDefault();
    };
    const online = () => void flush();
    window.addEventListener("beforeunload", warn);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("online", online);
    };
  }, [flush]);

  const q = sheet.questions[current]!;
  const total = sheet.questions.length;
  const answeredCount = sheet.questions.filter((x) => answers[x.id]).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirming || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowRight") setCurrent((c) => Math.min(total - 1, c + 1));
      else if (e.key === "ArrowLeft") setCurrent((c) => Math.max(0, c - 1));
      else {
        const idx = LETTERS.indexOf(e.key.toUpperCase());
        const opt = q.options[idx];
        if (idx >= 0 && opt) choose(q.id, opt.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, total, confirming]);

  const urgent = remaining <= 60_000;
  const toggleReview = () =>
    setReview((prev) => {
      const n = new Set(prev);
      if (n.has(q.id)) n.delete(q.id);
      else n.add(q.id);
      return n;
    });

  return (
    <div className="mx-auto max-w-6xl px-4 pb-28 pt-4 sm:px-6 lg:pb-10">
      {/* Exam bar */}
      <div className="sticky top-16 z-20 -mx-4 flex items-center justify-between gap-3 border-b border-rule bg-paper/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="min-w-0">
          <p className="truncate font-display font-semibold">{sheet.title}</p>
          <SaveIndicator state={saveState} />
        </div>
        <div
          role="timer"
          aria-live={urgent ? "assertive" : "off"}
          aria-label={`Time left ${formatClock(remaining)}`}
          className={cn(
            "rounded-[var(--radius-control)] px-4 py-1.5 font-display text-2xl font-semibold tabular",
            urgent ? "timer-urgent text-ink" : "bg-marker text-ink",
          )}
        >
          {formatClock(remaining)}
        </div>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_300px]">
        {/* Question */}
        <section className="relative min-h-[22rem] overflow-hidden rounded-[var(--radius-panel)] border border-rule bg-surface p-5 sm:p-8" aria-live="polite">
          <Watermark name={viewer.name} email={viewer.email} density={3} tone="dark" />
          <div className="relative z-10">
            <div className="flex items-center justify-between gap-3 text-sm text-graphite">
              <span className="font-display font-semibold text-ink tabular">
                Question {current + 1} <span className="font-normal text-mist">of {total}</span>
              </span>
              <span className="tabular">
                {q.marks} {q.marks === 1 ? "mark" : "marks"}
                {sheet.negativePercent > 0 ? ` · −${Math.round((q.marks * sheet.negativePercent) / 100 * 100) / 100} if wrong` : ""}
              </span>
            </div>
            <p className="mt-5 whitespace-pre-line text-lg leading-relaxed sm:text-xl">{q.text}</p>
            {q.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={q.imageUrl} alt="Figure for this question" draggable={false} className="mt-5 max-h-80 rounded-[var(--radius-control)] border border-rule" />
            ) : null}

            <fieldset className="mt-7">
              <legend className="sr-only">Choose one answer</legend>
              <div className="flex flex-col gap-3">
                {q.options.map((o, i) => {
                  const selected = answers[q.id] === o.id;
                  return (
                    <label
                      key={o.id}
                      className={cn(
                        "flex cursor-pointer items-start gap-4 rounded-[var(--radius-control)] border px-4 py-3 transition-colors",
                        selected ? "border-ink bg-pen-wash/60" : "border-rule hover:border-rule-strong hover:bg-paper",
                      )}
                    >
                      <input
                        type="radio"
                        name={`q-${q.id}`}
                        value={o.id}
                        checked={selected}
                        onChange={() => choose(q.id, o.id)}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pen",
                          selected ? "border-ink bg-ink text-white" : "border-rule-strong text-graphite",
                        )}
                      >
                        {LETTERS[i]}
                      </span>
                      <span className="pt-1 leading-relaxed">{o.text}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" onClick={toggleReview} aria-pressed={review.has(q.id)}>
                <Bookmark className={cn("size-4", review.has(q.id) && "fill-marker text-[#8a5a00]")} aria-hidden />
                {review.has(q.id) ? "Marked for review" : "Mark for review"}
              </Button>
              {answers[q.id] ? (
                <Button variant="ghost" size="sm" onClick={() => choose(q.id, null)}>
                  Clear answer
                </Button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Answer sheet */}
        <aside className="lg:sticky lg:top-36 lg:self-start">
          <div className="rounded-[var(--radius-panel)] border border-rule bg-surface p-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display font-semibold">Answer sheet</h2>
              <span className="text-sm text-graphite tabular">
                {answeredCount}/{total} answered
              </span>
            </div>
            <ol className="mt-4 grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-5">
              {sheet.questions.map((x, i) => {
                const done = Boolean(answers[x.id]);
                const flagged = review.has(x.id);
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => setCurrent(i)}
                      aria-current={i === current ? "step" : undefined}
                      aria-label={`Question ${i + 1}${done ? ", answered" : ""}${flagged ? ", marked for review" : ""}`}
                      className={cn(
                        "relative flex size-10 items-center justify-center rounded-full border-2 text-sm font-semibold tabular transition-colors",
                        done ? "border-ink bg-ink text-white" : "border-rule-strong text-graphite hover:border-graphite",
                        i === current && "ring-4 ring-marker",
                      )}
                    >
                      {i + 1}
                      {flagged ? <span aria-hidden className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-surface bg-marker" /> : null}
                    </button>
                  </li>
                );
              })}
            </ol>
            <dl className="mt-5 flex flex-wrap gap-x-4 gap-y-1.5 text-[0.8125rem] text-graphite">
              <Legend swatch="bg-ink">Answered</Legend>
              <Legend swatch="border-2 border-rule-strong">Not answered</Legend>
              <Legend swatch="bg-marker">For review</Legend>
            </dl>
          </div>
          <div className="mt-4 hidden lg:block">
            <Button className="w-full" size="lg" onClick={() => setConfirming(true)}>
              Submit test
            </Button>
          </div>
        </aside>
      </div>

      {/* Bottom navigation (mobile-first) */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-surface/95 backdrop-blur lg:static lg:mt-6 lg:border-0 lg:bg-transparent">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-0">
          <Button variant="secondary" onClick={() => setCurrent((c) => Math.max(0, c - 1))} disabled={current === 0}>
            <ArrowLeft className="size-4" aria-hidden /> Previous
          </Button>
          <div className="lg:hidden">
            <Button onClick={() => setConfirming(true)} variant="secondary">
              Submit
            </Button>
          </div>
          <Button onClick={() => setCurrent((c) => Math.min(total - 1, c + 1))} disabled={current === total - 1}>
            Next <ArrowRight className="size-4" aria-hidden />
          </Button>
        </div>
      </nav>

      {confirming ? (
        <div role="dialog" aria-modal="true" aria-labelledby="confirm-h" className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-[var(--radius-panel)] bg-surface p-6 shadow-2xl">
            <h2 id="confirm-h" className="text-xl font-semibold">
              Submit your answers?
            </h2>
            <p className="mt-2 text-graphite">
              You&apos;ve answered <strong className="text-ink">{answeredCount}</strong> of {total} questions.
              {total - answeredCount > 0 ? ` ${total - answeredCount} will be left blank.` : ""} You can&apos;t change answers after submitting.
            </p>
            {submitError ? (
              <p role="alert" className="mt-4 text-sm text-danger">
                {submitError}
              </p>
            ) : null}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={() => setConfirming(false)} disabled={submitting} autoFocus>
                Keep working
              </Button>
              <Button onClick={submit} disabled={submitting}>
                {submitting ? "Submitting…" : "Submit test"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {submitting && !confirming ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 text-white">
          <span className="inline-flex items-center gap-2 text-lg">
            <Loader2 className="size-5 animate-spin" aria-hidden /> Time&apos;s up — submitting your answers…
          </span>
        </div>
      ) : null}
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "saving")
    return (
      <span className="inline-flex items-center gap-1 text-[0.8125rem] text-graphite">
        <Loader2 className="size-3 animate-spin" aria-hidden /> Saving…
      </span>
    );
  if (state === "offline")
    return (
      <span className="inline-flex items-center gap-1 text-[0.8125rem] text-danger">
        <CloudOff className="size-3" aria-hidden /> Offline — your answers will save when you reconnect
      </span>
    );
  if (state === "saved")
    return (
      <span className="inline-flex items-center gap-1 text-[0.8125rem] text-success">
        <Check className="size-3" aria-hidden /> All answers saved
      </span>
    );
  return <span className="text-[0.8125rem] text-graphite">Answers save automatically</span>;
}

function Legend({ swatch, children }: { swatch: string; children: React.ReactNode }) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <dt aria-hidden className={cn("size-3 rounded-full", swatch)} />
      <dd>{children}</dd>
    </div>
  );
}
