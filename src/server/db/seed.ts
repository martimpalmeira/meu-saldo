import { config } from "dotenv"

config({ path: [".env.local", ".env"], quiet: true })

async function main() {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error("DATABASE_URL não definida. Copie .env.example para .env.local e preencha.")
    process.exit(1)
  }
  const { createDb } = await import("./client")
  const { pool } = createDb(url)
  try {
    // The demo user (demo@meusaldo.app) with 12 months of data is created in Fase 7.
    await pool.query("select 1")
    console.log("Conexão OK. Nada para semear ainda (o usuário demo chega na Fase 7).")
  } finally {
    await pool.end()
  }
}

main().catch((error: unknown) => {
  console.error("Falha ao rodar o seed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
