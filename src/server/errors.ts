import "server-only";
import { ZodError } from "zod";
import { AuthError } from "./auth/guards";
import { RateLimitError } from "./security/rate-limit";

/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    message: string,
    public code: "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "INVALID" | "EXPIRED" = "INVALID",
  ) {
    super(message);
  }
}

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Wraps Server Action bodies: known errors become user-facing messages, everything else
 * is logged server-side and replaced with a generic message (no stack traces or SQL leak to the client).
 */
export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof AppError || e instanceof AuthError || e instanceof RateLimitError) {
      return { ok: false, error: e.message };
    }
    if (e instanceof ZodError) {
      return { ok: false, error: e.issues[0]?.message ?? "Some fields are invalid." };
    }
    // Let Next.js redirect()/notFound() control-flow errors propagate.
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) {
      throw e;
    }
    console.error("[action] unexpected error", e);
    return { ok: false, error: "Something went wrong on our side. Try again in a moment." };
  }
}
