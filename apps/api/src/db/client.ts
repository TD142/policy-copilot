import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { join } from "node:path";
import pg from "pg";
import * as schema from "./schema.ts";

const MIGRATIONS = join(import.meta.dirname, "../../drizzle");
/** Any fixed number; every process that migrates takes the same lock. */
const MIGRATION_LOCK = 270_010;

/**
 * Connects and applies any pending migrations, so the schema always matches the code. The API
 * and the MCP server both do this on start, so migrations run under an advisory lock: a second
 * process waits, then finds nothing left to apply.
 */
export const connectDatabase = async (url: string) => {
  const pool = new pg.Pool({ connectionString: url });
  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [MIGRATION_LOCK]);
    await migrate(drizzle(client), { migrationsFolder: MIGRATIONS });
  } finally {
    // Closing the connection, rather than returning it to the pool, releases the lock.
    client.release(true);
  }
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
};

export type Database = Awaited<ReturnType<typeof connectDatabase>>["db"];
