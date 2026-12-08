import { generateCodeVerifier, generateState } from "arctic";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { baseCookie, cookieNames } from "@/server/auth/cookies";
import { googleClient } from "@/server/auth/google";
import { env } from "@/server/env";
import { rateLimit } from "@/server/security/rate-limit";
import { clientIp } from "@/server/security/request";

const FLOW_TTL_SEC = 10 * 60;

/** Starts Google sign-in (Authorization Code + PKCE + state). */
export async function GET() {
  const limited = await rateLimit(`auth:start:${await clientIp()}`, 20, 60);
  if (!limited.ok) return NextResponse.redirect(new URL("/login?error=rate_limited", env().APP_URL));

  const state = generateState();
  const verifier = generateCodeVerifier();
  const url = googleClient().createAuthorizationURL(state, verifier, ["openid", "email", "profile"]);
  url.searchParams.set("prompt", "select_account");

  const jar = await cookies();
  jar.set(cookieNames.oauthState(), state, { ...baseCookie(), maxAge: FLOW_TTL_SEC });
  jar.set(cookieNames.oauthVerifier(), verifier, { ...baseCookie(), maxAge: FLOW_TTL_SEC });

  return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store" } });
}
