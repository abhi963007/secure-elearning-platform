import "server-only";
import Redis from "ioredis";
import { env } from "../env";

/**
 * Fixed-window rate limiter.
 * Uses Redis when REDIS_URL is set (shared across all app replicas behind the load balancer),
 * and falls back to an in-process map for single-instance/dev setups.
 */

type Result = { ok: boolean; remaining: number; resetSec: number };

const g = globalThis as unknown as { __redis?: Redis | null; __rlMem?: Map<string, { n: number; reset: number }> };

function redis(): Redis | null {
  if (g.__redis !== undefined) return g.__redis;
  const url = env().REDIS_URL;
  if (!url) return (g.__redis = null);
  const client = new Redis(url, { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: false });
  client.on("error", (e) => console.error("[redis]", e.message));
  return (g.__redis = client);
}

export async function rateLimit(key: string, limit: number, windowSec: number): Promise<Result> {
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  const k = `rl:${key}:${bucket}`;
  const resetSec = (bucket + 1) * windowSec - Math.floor(Date.now() / 1000);

  const r = redis();
  if (r && r.status === "ready") {
    try {
      const res = await r.multi().incr(k).expire(k, windowSec + 1).exec();
      const n = Number(res?.[0]?.[1] ?? 0);
      return { ok: n <= limit, remaining: Math.max(0, limit - n), resetSec };
    } catch (e) {
      console.error("[rate-limit] redis failed, using memory", (e as Error).message);
    }
  }

  const mem = (g.__rlMem ??= new Map());
  const now = Date.now();
  if (mem.size > 50_000) for (const [mk, v] of mem) if (v.reset < now) mem.delete(mk);
  const entry = mem.get(k);
  if (!entry || entry.reset < now) {
    mem.set(k, { n: 1, reset: now + windowSec * 1000 });
    return { ok: true, remaining: limit - 1, resetSec };
  }
  entry.n += 1;
  return { ok: entry.n <= limit, remaining: Math.max(0, limit - entry.n), resetSec };
}

export class RateLimitError extends Error {
  constructor(public retryAfterSec: number) {
    super("Too many requests. Please wait a moment and try again.");
  }
}

export async function enforceRateLimit(key: string, limit: number, windowSec: number) {
  const r = await rateLimit(key, limit, windowSec);
  if (!r.ok) throw new RateLimitError(r.resetSec);
}

export async function pingRedis(): Promise<"up" | "down" | "disabled"> {
  const r = redis();
  if (!r) return "disabled";
  if (r.status !== "ready") {
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 1500);
      r.once("ready", () => {
        clearTimeout(t);
        resolve();
      });
    });
  }
  try {
    return (await r.ping()) === "PONG" ? "up" : "down";
  } catch {
    return "down";
  }
}
