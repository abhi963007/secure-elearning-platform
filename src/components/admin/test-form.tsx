"use client";

import { useActionState } from "react";
import { toLocalInput } from "@/lib/format";
import { Field, Input, Select, Textarea, Toggle } from "../ui/field";
import { FormMessage } from "../ui/form-message";
import { SubmitButton } from "../ui/submit-button";
import { saveTestAction } from "@/server/actions/admin";

type Test = {
  id: string;
  title: string;
  instructions: string;
  durationSec: number;
  maxAttempts: number;
  negativePercent: number;
  passPercent: number;
  resultMode: "SCORE_ONLY" | "SCORE_AND_ANSWERS";
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  availableFrom: Date | null;
  availableUntil: Date | null;
  position: number;
  isPublished: boolean;
};

export function TestForm({ courseId, test }: { courseId: string; test?: Test }) {
  const [state, action] = useActionState(saveTestAction, null);
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="courseId" value={courseId} />
      {test ? <input type="hidden" name="id" value={test.id} /> : null}
      <Field label="Test title" htmlFor="t-title">
        <Input id="t-title" name="title" required maxLength={200} defaultValue={test?.title} />
      </Field>
      <Field label="Instructions for students (optional)" htmlFor="t-ins">
        <Textarea id="t-ins" name="instructions" rows={2} maxLength={4000} defaultValue={test?.instructions} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Time limit (minutes)" htmlFor="t-dur">
          <Input id="t-dur" name="durationMin" type="number" min={1} max={600} required defaultValue={test ? Math.round(test.durationSec / 60) : 30} />
        </Field>
        <Field label="Attempts allowed" htmlFor="t-att" hint="0 means unlimited.">
          <Input id="t-att" name="maxAttempts" type="number" min={0} max={100} required defaultValue={test?.maxAttempts ?? 1} />
        </Field>
        <Field label="Negative marking (%)" htmlFor="t-neg" hint="e.g. 25 = lose ¼ mark.">
          <Input id="t-neg" name="negativePercent" type="number" min={0} max={100} required defaultValue={test?.negativePercent ?? 0} />
        </Field>
        <Field label="Pass mark (%)" htmlFor="t-pass">
          <Input id="t-pass" name="passPercent" type="number" min={0} max={100} required defaultValue={test?.passPercent ?? 40} />
        </Field>
      </div>
      <Field label="After submitting, students see" htmlFor="t-mode">
        <Select id="t-mode" name="resultMode" defaultValue={test?.resultMode ?? "SCORE_ONLY"}>
          <option value="SCORE_ONLY">Only their total marks</option>
          <option value="SCORE_AND_ANSWERS">Marks plus correct answers and explanations</option>
        </Select>
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Opens at (optional)" htmlFor="t-from" hint="India time.">
          <Input id="t-from" name="availableFrom" type="datetime-local" defaultValue={toLocalInput(test?.availableFrom)} />
        </Field>
        <Field label="Closes at (optional)" htmlFor="t-until" hint="India time.">
          <Input id="t-until" name="availableUntil" type="datetime-local" defaultValue={toLocalInput(test?.availableUntil)} />
        </Field>
      </div>
      <input type="hidden" name="position" value={test?.position ?? 0} />
      <div className="flex flex-col gap-1">
        <Toggle name="shuffleQuestions" label="Shuffle question order for each student" defaultChecked={test?.shuffleQuestions ?? false} />
        <Toggle name="shuffleOptions" label="Shuffle answer options for each student" defaultChecked={test?.shuffleOptions ?? false} />
        <Toggle name="isPublished" label="Visible to students" defaultChecked={test?.isPublished ?? false} />
      </div>
      <FormMessage state={state} success="Test saved." />
      <div>
        <SubmitButton>{test ? "Save settings" : "Create test"}</SubmitButton>
      </div>
    </form>
  );
}
