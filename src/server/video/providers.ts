import "server-only";
import { createHash } from "node:crypto";
import { env } from "../env";
import { AppError } from "../errors";

export type Viewer = { name: string; email: string };
export type Playback = { embedUrl: string; expiresAt: number; provider: "BUNNY" | "VDOCIPHER" };

/** Only these hosts may ever be framed by the player page (also mirrored in the CSP frame-src). */
export const PLAYER_ORIGINS = ["https://iframe.mediadelivery.net", "https://player.vdocipher.com"] as const;

const safeId = (id: string) => {
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(id)) throw new AppError("This video is misconfigured. Contact support.");
  return id;
};

/**
 * Bunny Stream — signed embed URL (Embed View Token Authentication must be enabled on the library).
 * token = SHA256_HEX(token_security_key + video_id + expires)
 */
function bunny(videoId: string, ttlSec: number): Playback {
  const { BUNNY_LIBRARY_ID, BUNNY_TOKEN_KEY } = env();
  if (!BUNNY_LIBRARY_ID || !BUNNY_TOKEN_KEY) throw new AppError("Video streaming is not configured yet.");
  const id = safeId(videoId);
  const expires = Math.floor(Date.now() / 1000) + ttlSec;
  const token = createHash("sha256").update(`${BUNNY_TOKEN_KEY}${id}${expires}`).digest("hex");
  const url = new URL(`https://iframe.mediadelivery.net/embed/${encodeURIComponent(BUNNY_LIBRARY_ID)}/${id}`);
  url.searchParams.set("token", token);
  url.searchParams.set("expires", String(expires));
  url.searchParams.set("autoplay", "false");
  url.searchParams.set("preload", "true");
  url.searchParams.set("responsive", "true");
  return { embedUrl: url.toString(), expiresAt: expires * 1000, provider: "BUNNY" };
}

/**
 * VdoCipher — Widevine/FairPlay DRM. Screen recorders capture a black frame on supported browsers.
 * The viewer's identity is burned into the stream as a moving watermark by VdoCipher itself.
 */
async function vdocipher(videoId: string, ttlSec: number, viewer: Viewer): Promise<Playback> {
  const secret = env().VDOCIPHER_API_SECRET;
  if (!secret) throw new AppError("Video streaming is not configured yet.");
  const id = safeId(videoId);
  const annotate = JSON.stringify([
    {
      type: "rtext",
      text: `${viewer.name} · ${viewer.email}`.slice(0, 120),
      alpha: "0.55",
      color: "0xFFFFFF",
      size: "14",
      interval: "6000",
    },
  ]);

  const res = await fetch(`https://dev.vdocipher.com/api/videos/${id}/otp`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Apisecret ${secret}` },
    body: JSON.stringify({ ttl: ttlSec, annotate }),
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) {
    console.error("[vdocipher] OTP request failed", res.status, (await res.text()).slice(0, 300));
    throw new AppError("The video could not be loaded right now. Try again in a minute.");
  }
  const data = (await res.json()) as { otp?: string; playbackInfo?: string };
  if (!data.otp || !data.playbackInfo) throw new AppError("The video could not be loaded right now.");
  const url = new URL("https://player.vdocipher.com/v2/");
  url.searchParams.set("otp", data.otp);
  url.searchParams.set("playbackInfo", data.playbackInfo);
  url.searchParams.set("primaryColor", "2F5BEA");
  return { embedUrl: url.toString(), expiresAt: Date.now() + ttlSec * 1000, provider: "VDOCIPHER" };
}

export async function createPlayback(
  provider: "BUNNY" | "VDOCIPHER",
  providerVideoId: string,
  viewer: Viewer,
): Promise<Playback> {
  const ttl = env().VIDEO_TOKEN_TTL_SEC;
  return provider === "BUNNY" ? bunny(providerVideoId, ttl) : vdocipher(providerVideoId, ttl, viewer);
}
