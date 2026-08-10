import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

export let pool: pg.Pool | null = null;
export let db: any = null; // NodePgDatabase<typeof schema>

if (!process.env.DATABASE_URL) {
  console.warn(
    "DATABASE_URL is not set. Database integration is disabled and database-dependent functionality will be unavailable.",
  );
} else {
  try {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
    db = drizzle(pool, { schema });
  } catch (error) {
    console.error("Failed to initialize database connection. Database integration is disabled.", error);
  }
}

export * from "./schema";
