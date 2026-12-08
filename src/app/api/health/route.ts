import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/server/db";
import { pingRedis } from "@/server/security/rate-limit";

/** Liveness/readiness probe used by the load balancer and Docker healthchecks. */
export async function GET() {
  const started = Date.now();
  let database: "up" | "down" = "down";
  try {
    await db.execute(sql`select 1`);
    database = "up";
  } catch {
    database = "down";
  }
  const redis = await pingRedis();
  const healthy = database === "up" && redis !== "down";
  return NextResponse.json(
    { status: healthy ? "ok" : "degraded", database, redis, latencyMs: Date.now() - started },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
