export const E2E_PORT = Number(process.env.E2E_PORT ?? 3100)
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://meusaldo:meusaldo@localhost:5433/meusaldo_e2e"
