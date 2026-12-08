import "server-only";
import { AppError } from "@/server/errors";

/** Runs a page loader; known access/not-found errors come back as a message instead of a crash. */
export async function safeLoad<T>(fn: () => Promise<T>): Promise<{ data: T; error: null } | { data: null; error: string }> {
  try {
    return { data: await fn(), error: null };
  } catch (e) {
    if (e instanceof AppError) return { data: null, error: e.message };
    throw e;
  }
}
