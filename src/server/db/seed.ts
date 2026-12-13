import { config } from "dotenv"

config({ path: [".env.local", ".env"], quiet: true })

/*
 * Development seed: (re)creates the demo user (spec 10) with 12 months of data.
 * Run with `pnpm db:seed`. The password comes from DEMO_PASSWORD (see .env.example).
 */
async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL não definida. Copie .env.example para .env.local e preencha.")
    process.exit(1)
  }
  if (process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production") {
    console.error("O seed de demonstração não roda em produção.")
    process.exit(1)
  }
  // Development-only demo password (also documented in .env.example).
  const password = process.env.DEMO_PASSWORD || "demo meu saldo 2026"
  const { todayInTimeZone } = await import("@/lib/dates")
  const { DEMO_EMAIL, seedDemoUser } = await import("@/server/services/demo-user")
  const started = Date.now()
  console.warn(`Criando o usuário demo (${DEMO_EMAIL})... isso leva alguns minutos no Neon.`)
  try {
    const result = await seedDemoUser({ today: todayInTimeZone("America/Sao_Paulo"), password })
    console.warn(
      `Pronto: ${result.total} lançamentos em ${Math.round((Date.now() - started) / 1000)}s. Entre com ${DEMO_EMAIL} (senha em DEMO_PASSWORD, ou a padrão do .env.example).`,
    )
  } finally {
    const holder = globalThis as unknown as { __meuSaldoDb?: { pool: { end(): Promise<void> } } }
    await holder.__meuSaldoDb?.pool.end()
  }
}

main().catch((error: unknown) => {
  console.error("Falha ao rodar o seed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
