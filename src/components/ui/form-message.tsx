import { CircleAlert, CircleCheck } from "lucide-react";

export function FormMessage({
  state,
  success,
}: {
  state: { ok: boolean; error?: string } | null | undefined;
  success?: string;
}) {
  if (!state) return null;
  if (!state.ok && "error" in state && state.error) {
    return (
      <p role="alert" className="flex items-start gap-2 rounded-[var(--radius-control)] bg-danger-wash px-3 py-2 text-sm text-danger">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        {state.error}
      </p>
    );
  }
  if (state.ok && success) {
    return (
      <p role="status" className="flex items-start gap-2 rounded-[var(--radius-control)] bg-success-wash px-3 py-2 text-sm text-success">
        <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        {success}
      </p>
    );
  }
  return null;
}
