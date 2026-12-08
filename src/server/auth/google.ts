import "server-only";
import { decodeIdToken, Google } from "arctic";
import { z } from "zod";
import { env } from "../env";

export function googleClient() {
  const e = env();
  return new Google(e.GOOGLE_CLIENT_ID, e.GOOGLE_CLIENT_SECRET, `${e.APP_URL}/api/auth/google/callback`);
}

const claimsSchema = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
  aud: z.string(),
  sub: z.string().min(1).max(255),
  email: z.email().max(320),
  email_verified: z.boolean(),
  name: z.string().max(200).optional(),
  picture: z.url().max(1000).optional(),
});

export type GoogleClaims = z.infer<typeof claimsSchema>;

/**
 * The ID token is received directly from Google's token endpoint over TLS using our client secret,
 * so (per OIDC Core §3.1.3.7) we validate issuer + audience + verified email rather than the signature.
 */
export function parseGoogleIdToken(idToken: string): GoogleClaims {
  const claims = claimsSchema.parse(decodeIdToken(idToken));
  if (claims.aud !== env().GOOGLE_CLIENT_ID) throw new Error("ID token audience mismatch");
  if (!claims.email_verified) throw new Error("Google email is not verified");
  return { ...claims, email: claims.email.toLowerCase() };
}
