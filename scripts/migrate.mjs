// Applies pending SQL migrations from ./drizzle. Safe to run on every deploy (idempotent, transactional).
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: url, max: 1 });
try {
  // Advisory lock so several replicas starting together never migrate concurrently.
  const client = await pool.connect();
  await client.query("select pg_advisory_lock(727274001)");
  try {
    await migrate(drizzle(client), { migrationsFolder: new URL("../drizzle", import.meta.url).pathname });
    console.log("[migrate] database is up to date");
  } finally {
    await client.query("select pg_advisory_unlock(727274001)");
    client.release();
  }
} catch (e) {
  console.error("[migrate] failed:", e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
