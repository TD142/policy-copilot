import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { join } from "node:path";
import pg from "pg";
import * as schema from "./schema.ts";

const MIGRATIONS = join(import.meta.dirname, "../../drizzle");

/** Connects and applies any pending migrations, so the schema always matches the code. */
export const connectDatabase = async (url: string) => {
  const pool = new pg.Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return { db, close: () => pool.end() };
};

export type Database = Awaited<ReturnType<typeof connectDatabase>>["db"];
