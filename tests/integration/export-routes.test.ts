import { NextRequest } from "next/server"
import { describe, expect, it, vi } from "vitest"
import { GET as csvRoute } from "@/app/api/relatorios/csv/route"
import { GET as pdfRoute } from "@/app/api/relatorios/pdf/route"
import { GET as dataRoute } from "@/app/api/meus-dados/route"
import { EXPORT_LIMIT_ERROR } from "@/server/export/guard"
import { current } from "./request-mock"
import { createVerifiedUser, requestHeaders } from "./helpers"

vi.mock("next/headers", async () => (await import("./request-mock")).nextHeadersMock)
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))

const req = (path: string) => new NextRequest(`http://localhost:3000${path}`)

/** The proxy does not run on /api, so each download route must check the session itself. */
describe("download routes", () => {
  it("answer 401 without a session, for every export", async () => {
    current.headers = new Headers()
    for (const res of [
      await csvRoute(req("/api/relatorios/csv?mes=2026-12")),
      await pdfRoute(req("/api/relatorios/pdf?mes=2026-12")),
      await dataRoute(),
    ]) {
      expect(res.status).toBe(401)
      expect(await res.json()).toEqual({ error: expect.stringMatching(/Entre de novo/) })
    }
  })

  it("serve private, uncacheable files and stop after the hourly limit", async () => {
    const created = await createVerifiedUser()
    current.headers = requestHeaders(created.cookie)

    const csv = await csvRoute(req("/api/relatorios/csv?mes=2026-12"))
    expect(csv.status).toBe(200)
    expect(csv.headers.get("cache-control")).toBe("private, no-store")
    expect(csv.headers.get("x-content-type-options")).toBe("nosniff")
    expect(csv.headers.get("content-disposition")).toMatch(/attachment; filename=/)

    // Full LGPD export: 5 per hour.
    for (let i = 0; i < 5; i++) expect((await dataRoute()).status).toBe(200)
    const blocked = await dataRoute()
    expect(blocked.status).toBe(429)
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0)
    expect(await blocked.json()).toEqual({ error: EXPORT_LIMIT_ERROR })
  })
})
