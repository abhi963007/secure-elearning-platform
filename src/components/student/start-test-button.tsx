"use client";

import { useState, useTransition } from "react";
import { Button } from "../ui/button";
import { startAttemptAction } from "@/server/actions/student";

export function StartTestButton({ testId, resume }: { testId: string; resume: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        size="lg"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await startAttemptAction(testId);
            if (r && !r.ok) setError(r.error);
          })
        }
      >
        {pending ? "Opening…" : resume ? "Resume test" : "Start test"}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
