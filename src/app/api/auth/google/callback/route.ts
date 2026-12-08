import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { cookieNames } from "@/server/auth/cookies";
import { ensureDeviceHash } from "@/server/auth/device";
import { googleClient, parseGoogleIdToken } from "@/server/auth/google";
import { env } from "@/server/env";
import { safeEqual } from "@/server/security/crypto";
import { rateLimit } from "@/server/security/rate-limit";
import { clientIp, describeDevice, userAgent } from "@/server/security/request";
import { completeGoogleLogin } from "@/server/services/login";

function go(path: string) {
  return NextResponse.redirect(new URL(path, env().APP_URL), { headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  const limited = await rateLimit(`auth:cb:${await clientIp()}`, 20, 60);
  if (!limited.ok) return go("/login?error=rate_limited");

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const jar = await cookies();
  const storedState = jar.get(cookieNames.oauthState())?.value;
  const verifier = jar.get(cookieNames.oauthVerifier())?.value;
  jar.delete(cookieNames.oauthState());
  jar.delete(cookieNames.oauthVerifier());

  if (!code || !state || !storedState || !verifier || !safeEqual(state, storedState)) {
    return go("/login?error=invalid_state");
  }

  let claims;
  try {
    const tokens = await googleClient().validateAuthorizationCode(code, verifier);
    claims = parseGoogleIdToken(tokens.idToken());
  } catch (e) {
    console.error("[auth] google callback failed", (e as Error).message);
    return go("/login?error=google_failed");
  }

  const device = { hash: await ensureDeviceHash(), label: describeDevice(await userAgent()) };
  const outcome = await completeGoogleLogin(claims, device);

  switch (outcome.kind) {
    case "ok":
      return go(outcome.role === "ADMIN" ? "/admin" : "/dashboard");
    case "blocked":
      return go("/login?error=blocked");
    case "account_conflict":
      return go("/login?error=account_conflict");
    case "device_mismatch":
      return go("/device-locked");
  }
}
