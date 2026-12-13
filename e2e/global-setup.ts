import { rm } from "node:fs/promises"
import { join } from "node:path"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { Client } from "pg"
import { E2E_DATABASE_URL } from "./env"

/** Fresh database + empty mail outbox for every E2E run (never the dev database). */
export default async function globalSetup() {
  await rm(join(process.cwd(), ".mail-outbox"), { recursive: true, force: true })
  const url = new URL(E2E_DATABASE_URL)
  const dbName = url.pathname.slice(1)
  if (!/_e2e$/.test(dbName)) throw new Error("E2E_DATABASE_URL must end in _e2e")
  const admin = new URL(url)
  admin.pathname = "/postgres"
  const client = new Client({ connectionString: admin.toString() })
  await client.connect()
  await client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`)
  await client.query(`CREATE DATABASE "${dbName}"`)
  await client.end()

  const target = new Client({ connectionString: E2E_DATABASE_URL })
  await target.connect()
  await migrate(drizzle(target), { migrationsFolder: "./src/server/db/migrations" })
  await target.end()
}
