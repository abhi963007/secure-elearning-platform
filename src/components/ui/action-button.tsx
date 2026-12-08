"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "./button";
import type { ComponentProps } from "react";

type Result = { ok: true; data?: unknown } | { ok: false; error: string };

/**
 * Runs a Server Action from a button. With `confirm`, the first click arms it
 * and the button asks for a second click (no blocking browser dialogs).
 */
export function ActionButton({
  action,
  confirm,
  children,
  pendingText = "Working…",
  ...props
}: Omit<ComponentProps<typeof Button>, "onClick" | "action"> & {
  action: () => Promise<Result | void>;
  confirm?: string;
  pendingText?: string;
}) {
  const [pending, start] = useTransition();
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        disabled={pending || props.disabled}
        aria-busy={pending}
        {...props}
        onClick={() => {
          if (confirm && !armed) return setArmed(true);
          setArmed(false);
          setError(null);
          start(async () => {
            const r = await action();
            if (r && !r.ok) setError(r.error);
          });
        }}
      >
        {pending ? pendingText : armed ? confirm : children}
      </Button>
      {error ? (
        <span role="alert" className="text-[0.8125rem] text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}
