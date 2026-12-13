import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { Client } from "pg"

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://meusaldo:meusaldo@localhost:5433/meusaldo_test"

/**
 * Recreates the integration database and applies every migration.
 * Uses the local Docker Postgres (docker compose up -d) or the CI service, never the dev database.
 */
export default async function setup() {
  const url = new URL(TEST_DATABASE_URL)
  const dbName = url.pathname.slice(1)
  if (!/^[a-z0-9_]+_test$/.test(dbName)) {
    throw new Error("TEST_DATABASE_URL must point to a database whose name ends in _test")
  }
  const admin = new URL(url)
  admin.pathname = "/postgres"

  const client = new Client({ connectionString: admin.toString() })
  try {
    await client.connect()
  } catch {
    throw new Error(
      "Postgres de teste indisponível. Rode `docker compose up -d` (porta 5433) ou defina TEST_DATABASE_URL.",
    )
  }
  await client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`)
  await client.query(`CREATE DATABASE "${dbName}"`)
  await client.end()

  const target = new Client({ connectionString: TEST_DATABASE_URL })
  await target.connect()
  await migrate(drizzle(target), { migrationsFolder: "./src/server/db/migrations" })
  await target.end()
}
