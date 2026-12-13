import { describe, expect, it } from "vitest"
import { isCronAuthorized } from "@/server/security/cron"

describe("isCronAuthorized", () => {
  const secret = "s".repeat(32)
  it("accepts only the exact bearer secret", () => {
    expect(isCronAuthorized(`Bearer ${secret}`, secret)).toBe(true)
    expect(isCronAuthorized(`Bearer ${secret}x`, secret)).toBe(false)
    expect(isCronAuthorized(secret, secret)).toBe(false)
    expect(isCronAuthorized(null, secret)).toBe(false)
  })
  it("fails closed without a configured secret", () => {
    expect(isCronAuthorized("Bearer ", undefined)).toBe(false)
    expect(isCronAuthorized("Bearer undefined", undefined)).toBe(false)
  })
})
