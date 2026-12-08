import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../env";
import * as schema from "./schema";

type DB = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __pool?: Pool; __db?: DB };

function create(): DB {
  const pool =
    globalForDb.__pool ??
    new Pool({
      connectionString: env().DATABASE_URL,
      max: env().DATABASE_POOL_MAX,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      // Abort runaway queries instead of letting them pile up under load.
      statement_timeout: 15_000,
      application_name: "elearning-web",
    });
  pool.on("error", (err) => console.error("[db] idle client error", err.message));
  globalForDb.__pool = pool;
  return drizzle(pool, { schema, casing: "snake_case" });
}

/** Lazily-initialised Drizzle client (one pool per process). */
export const db: DB = new Proxy({} as DB, {
  get(_t, prop) {
    globalForDb.__db ??= create();
    const real = globalForDb.__db;
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export { schema };
