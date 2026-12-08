import "server-only";
import { headers } from "next/headers";
import { env } from "../env";

/** Client IP. Proxy headers are only honoured when TRUST_PROXY is enabled (they are spoofable otherwise). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  if (env().TRUST_PROXY) {
    const real = h.get("x-real-ip");
    if (real) return real.trim();
    const fwd = h.get("x-forwarded-for");
    if (fwd) return fwd.split(",")[0]!.trim();
  }
  return "unknown";
}

export async function userAgent(): Promise<string> {
  return ((await headers()).get("user-agent") ?? "").slice(0, 400);
}

/** Human-friendly device label from a User-Agent string, e.g. "Chrome on Android". */
export function describeDevice(ua: string): string {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Firefox\//.test(ua)
            ? "Firefox"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Browser";
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /CrOS/.test(ua)
            ? "ChromeOS"
            : /Linux/.test(ua)
              ? "Linux"
              : "Unknown OS";
  const kind = /Mobi|Android|iPhone/.test(ua) ? "phone" : /iPad|Tablet/.test(ua) ? "tablet" : "computer";
  return `${browser} on ${os} (${kind})`;
}
