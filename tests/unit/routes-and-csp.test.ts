import { describe, expect, it } from "vitest"
import { authErrorMessage, GENERIC_ERROR, RATE_LIMIT_ERROR } from "@/lib/auth-errors"
import { buildCsp } from "@/lib/csp"
import { isProtectedPath, safeRedirectPath } from "@/lib/routes"

describe("safeRedirectPath", () => {
  it.each([
    ["/transacoes?mes=3", "/transacoes?mes=3"],
    ["/inicio#topo", "/inicio#topo"],
  ])("keeps same-site path %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected)
  })

  it.each([
    "https://malicioso.com",
    "//malicioso.com",
    "/\\malicioso.com",
    "javascript:alert(1)",
    "",
    null,
    undefined,
  ])("falls back for %s", (input) => {
    expect(safeRedirectPath(input)).toBe("/inicio")
  })
})

describe("isProtectedPath", () => {
  it("protects app routes but not auth or marketing pages", () => {
    expect(isProtectedPath("/inicio")).toBe(true)
    expect(isProtectedPath("/configuracoes/seguranca")).toBe(true)
    expect(isProtectedPath("/")).toBe(false)
    expect(isProtectedPath("/entrar")).toBe(false)
    expect(isProtectedPath("/iniciozzz")).toBe(false)
  })
})

describe("buildCsp", () => {
  it("uses the nonce with strict-dynamic and locks down framing and objects", () => {
    const csp = buildCsp({ nonce: "abc", dev: false, https: true })
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'")
    expect(csp).not.toContain("unsafe-eval")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("upgrade-insecure-requests")
  })

  it("allows eval and websockets only in development", () => {
    const csp = buildCsp({ nonce: "abc", dev: true, https: false })
    expect(csp).toContain("'unsafe-eval'")
    expect(csp).toContain("connect-src 'self' ws: wss:")
    expect(csp).not.toContain("upgrade-insecure-requests")
  })
})

describe("authErrorMessage", () => {
  it("maps known codes and statuses to friendly Portuguese", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" })).toMatch(
      /E-mail ou senha incorretos/,
    )
    expect(authErrorMessage({ status: 429 })).toBe(RATE_LIMIT_ERROR)
    expect(authErrorMessage({ status: 403 })).toMatch(/confirmou seu e-mail/)
  })

  it("never leaks unknown server messages", () => {
    expect(authErrorMessage({ code: "SOMETHING_INTERNAL", message: "db exploded at row 4" })).toBe(
      GENERIC_ERROR,
    )
    expect(authErrorMessage(null)).toBe(GENERIC_ERROR)
  })
})
