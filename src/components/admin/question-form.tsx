"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, Input, Textarea } from "../ui/field";
import { FormMessage } from "../ui/form-message";
import { SubmitButton } from "../ui/submit-button";
import { saveQuestionAction } from "@/server/actions/admin";

const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

type Q = {
  id: string;
  text: string;
  imageUrl: string | null;
  options: { id: string; text: string }[];
  correctOptionId: string;
  marks: number;
  explanation: string | null;
  position: number;
};

export function QuestionForm({ testId, question, nextPosition = 0 }: { testId: string; question?: Q; nextPosition?: number }) {
  const [state, action] = useActionState(saveQuestionAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const p = question?.id ?? "new";
  const correctIndex = question ? question.options.findIndex((o) => o.id === question.correctOptionId) : 0;

  useEffect(() => {
    if (state?.ok && !question) formRef.current?.reset();
  }, [state, question]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <input type="hidden" name="testId" value={testId} />
      {question ? <input type="hidden" name="id" value={question.id} /> : null}
      <Field label="Question" htmlFor={`q-text-${p}`}>
        <Textarea id={`q-text-${p}`} name="text" required rows={3} maxLength={5000} defaultValue={question?.text} />
      </Field>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-ink-soft">Options — pick the correct one</legend>
        {LETTERS.map((l, i) => (
          <div key={l} className="flex items-center gap-3">
            <label className="flex cursor-pointer items-center">
              <input
                type="radio"
                name="correct"
                value={l}
                defaultChecked={i === Math.max(0, correctIndex)}
                className="peer sr-only"
                aria-label={`Option ${l} is correct`}
              />
              <span className="flex size-8 items-center justify-center rounded-full border-2 border-rule-strong text-sm font-semibold text-graphite peer-checked:border-success peer-checked:bg-success peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pen">
                {l}
              </span>
            </label>
            <Input
              name="options"
              maxLength={1000}
              placeholder={i < 2 ? `Option ${l}` : `Option ${l} (optional)`}
              required={i < 2}
              defaultValue={question?.options[i]?.text ?? ""}
              aria-label={`Option ${l}`}
            />
          </div>
        ))}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[100px_100px_1fr]">
        <Field label="Marks" htmlFor={`q-marks-${p}`}>
          <Input id={`q-marks-${p}`} name="marks" type="number" min={1} max={100} required defaultValue={question?.marks ?? 1} />
        </Field>
        <Field label="Order" htmlFor={`q-pos-${p}`}>
          <Input id={`q-pos-${p}`} name="position" type="number" min={0} defaultValue={question?.position ?? nextPosition} />
        </Field>
        <Field label="Image link (optional)" htmlFor={`q-img-${p}`} hint="An https:// link to a diagram or figure.">
          <Input id={`q-img-${p}`} name="imageUrl" type="url" maxLength={1000} defaultValue={question?.imageUrl ?? ""} />
        </Field>
      </div>
      <Field label="Explanation (optional)" htmlFor={`q-exp-${p}`} hint="Shown only if the test shows correct answers after submitting.">
        <Textarea id={`q-exp-${p}`} name="explanation" rows={2} maxLength={4000} defaultValue={question?.explanation ?? ""} />
      </Field>
      <FormMessage state={state} success={question ? "Question saved." : "Question added."} />
      <div>
        <SubmitButton>{question ? "Save question" : "Add question"}</SubmitButton>
      </div>
    </form>
  );
}
