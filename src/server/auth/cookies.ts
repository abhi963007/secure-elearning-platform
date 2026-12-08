import "server-only";
import { isProd } from "../env";

/**
 * Cookie names. In production the `__Host-` prefix forces Secure + Path=/ + no Domain,
 * so cookies can't be set or overwritten by sub-domains.
 */
const prefix = () => (isProd() ? "__Host-" : "");

export const cookieNames = {
  session: () => `${prefix()}session`,
  device: () => `${prefix()}device`,
  oauthState: () => `${prefix()}oauth_state`,
  oauthVerifier: () => `${prefix()}oauth_verifier`,
  pendingDevice: () => `${prefix()}pending_device`,
};

export const baseCookie = () =>
  ({
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax" as const,
    path: "/",
  }) as const;
