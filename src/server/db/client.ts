import { drizzle } from "drizzle-orm/node-postgres"
import { Pool, type PoolConfig } from "pg"
import * as schema from "./schema"

/**
 * Creates a Drizzle client over a node-postgres pool.
 * Works with Neon (pooled connection string), local Postgres and CI service containers.
 * Kept free of `server-only` so CLI scripts (seed, migrations, tests) can reuse it.
 */
export function createDb(connectionString: string, options: PoolConfig = {}) {
  const pool = new Pool({ connectionString, max: 10, ...options })
  const db = drizzle({ client: pool, schema, casing: "snake_case" })
  return { db, pool }
}

export type Database = ReturnType<typeof createDb>["db"]
