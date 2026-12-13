import { describe, expect, it } from "vitest"
import { createMemoryLimiter } from "@/server/security/rate-limit"

describe("createMemoryLimiter", () => {
  it("allows up to max requests per window, then reports when to retry", async () => {
    let now = 1_000_000
    const limiter = createMemoryLimiter(() => now)
    const rule = { window: 60, max: 3 }
    for (let i = 0; i < 3; i++) expect((await limiter.consume("ip:1", rule)).allowed).toBe(true)
    const blocked = await limiter.consume("ip:1", rule)
    expect(blocked).toEqual({ allowed: false, retryAfter: 60 })

    now += 30_000
    expect((await limiter.consume("ip:1", rule)).retryAfter).toBe(30)

    now += 30_000
    expect((await limiter.consume("ip:1", rule)).allowed).toBe(true)
  })

  it("keeps keys and rules independent", async () => {
    const limiter = createMemoryLimiter(() => 0)
    const rule = { window: 60, max: 1 }
    expect((await limiter.consume("a", rule)).allowed).toBe(true)
    expect((await limiter.consume("b", rule)).allowed).toBe(true)
    expect((await limiter.consume("a", { window: 60, max: 5 })).allowed).toBe(true)
    expect((await limiter.consume("a", rule)).allowed).toBe(false)
  })
})
