import { afterAll, beforeEach, vi } from "vitest"

/** E-mails "sent" during the test file, captured instead of delivered. */
export type SentMail = { to: string; template: string; data: Record<string, unknown> }
export const outbox: SentMail[] = []

vi.mock("@/server/email/send", () => ({
  appUrl: () => "http://localhost:3000",
  sendEmail: async (mail: SentMail) => {
    outbox.push(mail)
  },
}))

beforeEach(async () => {
  outbox.length = 0
  // Each test starts with fresh rate-limit buckets.
  const g = globalThis as { __meuSaldoLimiter?: { reset?: () => void } }
  g.__meuSaldoLimiter?.reset?.()
})

afterAll(async () => {
  const g = globalThis as { __meuSaldoDb?: { pool: { end: () => Promise<void> } } }
  await g.__meuSaldoDb?.pool.end()
  delete g.__meuSaldoDb
})
