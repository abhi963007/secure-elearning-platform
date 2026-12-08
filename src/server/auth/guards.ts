import "server-only";
import { redirect } from "next/navigation";
import { getCurrentSession, type CurrentSession } from "./session";

/**
 * Data Access Layer guards. Every page, Server Action and Route Handler that touches protected data
 * must call one of these itself — layouts are not a security boundary.
 */

export async function requireUser(): Promise<CurrentSession> {
  const s = await getCurrentSession();
  if (!s) redirect("/login");
  return s;
}

export async function requireStudent(): Promise<CurrentSession> {
  const s = await requireUser();
  if (s.user.role !== "STUDENT") redirect("/admin");
  return s;
}

export async function requireAdmin(): Promise<CurrentSession> {
  const s = await requireUser();
  if (s.user.role !== "ADMIN") redirect("/dashboard");
  return s;
}

/** Variants for Server Actions / Route Handlers that must not redirect. */
export class AuthError extends Error {
  constructor(message = "Your session has ended. Sign in again to continue.") {
    super(message);
  }
}

export async function assertStudent(): Promise<CurrentSession> {
  const s = await getCurrentSession();
  if (!s || s.user.role !== "STUDENT") throw new AuthError();
  return s;
}

export async function assertAdmin(): Promise<CurrentSession> {
  const s = await getCurrentSession();
  if (!s || s.user.role !== "ADMIN") throw new AuthError("Admin access required.");
  return s;
}
