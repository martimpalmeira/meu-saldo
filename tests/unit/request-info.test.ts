import { describe, expect, it } from "vitest"
import { getApproxLocation, getClientIp, getRequestInfo } from "@/server/security/request-info"

describe("request info for the security history", () => {
  it("prefers Vercel's own forwarded header and takes the first (client) address", () => {
    expect(
      getClientIp(
        new Headers({ "x-vercel-forwarded-for": "200.1.1.1", "x-forwarded-for": "6.6.6.6" }),
      ),
    ).toBe("200.1.1.1")
    expect(getClientIp(new Headers({ "x-forwarded-for": "200.1.1.1, 10.0.0.1" }))).toBe("200.1.1.1")
    expect(getClientIp(new Headers({ "x-real-ip": "200.2.2.2" }))).toBe("200.2.2.2")
    expect(getClientIp(new Headers())).toBeNull()
  })

  it("builds an approximate location and tolerates bad encoding", () => {
    expect(
      getApproxLocation(
        new Headers({
          "x-vercel-ip-city": "S%C3%A3o%20Paulo",
          "x-vercel-ip-country-region": "SP",
          "x-vercel-ip-country": "BR",
        }),
      ),
    ).toBe("São Paulo, SP, BR")
    expect(getApproxLocation(new Headers({ "x-vercel-ip-city": "%E0%A4%A" }))).toBe("%E0%A4%A")
    expect(getApproxLocation(new Headers())).toBeNull()
  })

  it("caps the user agent and handles missing headers", () => {
    const info = getRequestInfo(new Headers({ "user-agent": "x".repeat(1000) }))
    expect(info.userAgent).toHaveLength(400)
    expect(getRequestInfo(null)).toEqual({
      ip: null,
      userAgent: null,
      device: null,
      location: null,
    })
  })
})
