import "server-only"

import { attachDatabasePool } from "@vercel/functions"
import { env } from "@/lib/env"
import { createDb, type Database } from "./client"

type DbSingleton = ReturnType<typeof createDb>

// Reuse the pool across hot reloads in development.
const globalForDb = globalThis as unknown as { __meuSaldoDb?: DbSingleton }

const instance = globalForDb.__meuSaldoDb ?? createDb(env.DATABASE_URL)
if (env.NODE_ENV !== "production") globalForDb.__meuSaldoDb = instance

// On Vercel Fluid compute, lets idle connections close before the instance is suspended.
attachDatabasePool(instance.pool)

export const db: Database = instance.db
