"use client";

import { useActionState } from "react";
import { FormMessage } from "../ui/form-message";
import { SubmitButton } from "../ui/submit-button";
import { importQuestionsAction } from "@/server/actions/admin";

const TEMPLATE =
  "question,option_a,option_b,option_c,option_d,correct,marks,explanation,image_url\n" +
  '"What is 2 + 2?",3,4,5,6,B,1,"Two plus two is four.",\n';

export function CsvImport({ testId }: { testId: string }) {
  const [state, action] = useActionState(importQuestionsAction, null);
  const templateHref = `data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="testId" value={testId} />
      <p className="text-sm text-graphite">
        Columns: <code className="rounded bg-paper px-1">question</code>, <code className="rounded bg-paper px-1">option_a</code>…
        <code className="rounded bg-paper px-1">option_f</code>, <code className="rounded bg-paper px-1">correct</code> (A–F), and optionally{" "}
        <code className="rounded bg-paper px-1">marks</code>, <code className="rounded bg-paper px-1">explanation</code>,{" "}
        <code className="rounded bg-paper px-1">image_url</code>. If any row has a problem, nothing is imported.{" "}
        <a href={templateHref} download="questions-template.csv" className="text-pen hover:underline">
          Download a template
        </a>
      </p>
      <input
        type="file"
        name="file"
        accept=".csv,text/csv"
        required
        className="block w-full text-sm text-graphite file:mr-4 file:h-10 file:rounded-[var(--radius-control)] file:border file:border-rule-strong file:bg-surface file:px-4 file:font-medium file:text-ink hover:file:bg-paper"
      />
      <FormMessage state={state} success={state?.ok && state.data.imported ? `Imported ${state.data.imported} questions.` : undefined} />
      {state?.ok && state.data.errors.length ? (
        <div role="alert" className="rounded-[var(--radius-control)] bg-danger-wash px-4 py-3 text-sm text-danger">
          <p className="font-medium">Nothing was imported. Fix these rows and try again:</p>
          <ul className="mt-2 list-disc pl-5">
            {state.data.errors.map((e) => (
              <li key={`${e.row}-${e.message}`}>
                Row {e.row}: {e.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div>
        <SubmitButton variant="secondary" pendingText="Importing…">
          Import questions
        </SubmitButton>
      </div>
    </form>
  );
}
