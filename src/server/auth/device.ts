import "server-only";
import { cookies } from "next/headers";
import { hmac, randomToken } from "../security/crypto";
import { baseCookie, cookieNames } from "./cookies";

const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 400; // browsers cap at ~400 days

/** Validates the device cookie format and returns its keyed hash (what we store in the DB). */
export function deviceHashFromCookie(value: string | undefined): string | null {
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  return hmac("device", value);
}

/**
 * Returns this browser's device hash, minting a new device cookie when none exists.
 * The raw id lives only in an httpOnly cookie; the DB stores an HMAC of it,
 * so a database leak cannot be used to impersonate a device.
 * Callable only from Route Handlers / Server Actions.
 */
export async function ensureDeviceHash(): Promise<string> {
  const jar = await cookies();
  const existing = deviceHashFromCookie(jar.get(cookieNames.device())?.value);
  if (existing) return existing;
  const id = randomToken(32);
  jar.set(cookieNames.device(), id, { ...baseCookie(), maxAge: DEVICE_COOKIE_MAX_AGE });
  return hmac("device", id);
}
