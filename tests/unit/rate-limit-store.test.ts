import { afterEach, describe, expect, it, vi } from "vitest"

/** Which store backs the limiter, depending on the environment (spec 9: fail closed). */
async function loadWith(env: Record<string, unknown>, production: boolean) {
  vi.resetModules()
  ;(globalThis as { __meuSaldoLimiter?: unknown }).__meuSaldoLimiter = undefined
  vi.doMock("@/lib/env", () => ({ env, isProductionDeployment: production }))
  const limit = vi.fn(async () => ({ success: false, reset: Date.now() + 42_000 }))
  const slidingWindow = vi.fn(() => "sliding")
  vi.doMock("@upstash/redis", () => ({ Redis: vi.fn(function Redis() {}) }))
  vi.doMock("@upstash/ratelimit", () => ({
    Ratelimit: Object.assign(
      vi.fn(function Ratelimit() {
        return { limit }
      }),
      { slidingWindow },
    ),
  }))
  const mod = await import("@/server/security/rate-limit")
  return { ...mod, limit, slidingWindow }
}

afterEach(() => {
  vi.doUnmock("@/lib/env")
  vi.doUnmock("@upstash/redis")
  vi.doUnmock("@upstash/ratelimit")
  ;(globalThis as { __meuSaldoLimiter?: unknown }).__meuSaldoLimiter = undefined
})

describe("rate limit store", () => {
  it("refuses to run in production without Upstash (never an in-memory limit there)", async () => {
    const { consumeRateLimit, RATE_LIMITS } = await loadWith({}, true)
    expect(() => consumeRateLimit("login:x", RATE_LIMITS.sendEmail)).toThrow(/Upstash/)
  })

  it("uses Upstash with a sliding window when configured, and reports when to retry", async () => {
    const { consumeRateLimit, RATE_LIMITS, limit, slidingWindow } = await loadWith(
      { UPSTASH_REDIS_REST_URL: "https://example.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" },
      true,
    )
    const res = await consumeRateLimit("export:u1", RATE_LIMITS.export)
    expect(slidingWindow).toHaveBeenCalledWith(30, "3600 s")
    expect(limit).toHaveBeenCalledWith("export:u1")
    expect(res.allowed).toBe(false)
    expect(res.retryAfter).toBeGreaterThanOrEqual(41)
    // Same rule again reuses the limiter.
    await consumeRateLimit("export:u2", RATE_LIMITS.export)
    expect(slidingWindow).toHaveBeenCalledTimes(1)
  })

  it("falls back to memory in development", async () => {
    const { consumeRateLimit } = await loadWith({}, false)
    expect((await consumeRateLimit("k", { window: 60, max: 1 })).allowed).toBe(true)
    expect((await consumeRateLimit("k", { window: 60, max: 1 })).allowed).toBe(false)
  })
})
