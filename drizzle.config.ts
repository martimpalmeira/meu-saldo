import { config } from "dotenv"
import { defineConfig } from "drizzle-kit"

config({ path: [".env.local", ".env"], quiet: true })

// Migrations prefer the direct (unpooled) connection, as Neon recommends; the Vercel + Neon
// integration sets DATABASE_URL_UNPOOLED. Elsewhere DATABASE_URL is used.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
if (!url) {
  throw new Error("DATABASE_URL não definida. Copie .env.example para .env.local e preencha.")
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema/index.ts",
  out: "./src/server/db/migrations",
  dbCredentials: { url },
  casing: "snake_case",
  strict: true,
  verbose: true,
})
