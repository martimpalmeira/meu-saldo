import { describe, expect, it } from "vitest"
import { isActivePath, MORE_ITEMS, NAV, SIDEBAR_GROUPS } from "@/components/layout/nav-config"

describe("navigation", () => {
  it("matches the current section and its sub-pages", () => {
    expect(isActivePath("/transacoes", "/transacoes")).toBe(true)
    expect(isActivePath("/transacoes/123", "/transacoes")).toBe(true)
    expect(isActivePath("/transacoes-antigas", "/transacoes")).toBe(false)
    expect(isActivePath("/inicio", "/transacoes")).toBe(false)
  })

  it("uses Portuguese routes for every section", () => {
    const hrefs = Object.values(NAV).map((item) => item.href)
    expect(hrefs).toEqual(expect.arrayContaining(["/inicio", "/transacoes", "/relatorios"]))
    for (const href of hrefs) expect(href).toMatch(/^\/[a-z]+$/)
  })

  it("reaches every section from the sidebar or the mobile 'Mais' screen", () => {
    const sidebar = SIDEBAR_GROUPS.flatMap((g) => g.items.map((i) => i.href))
    const mobile = [
      NAV.inicio.href,
      NAV.transacoes.href,
      NAV.relatorios.href,
      ...MORE_ITEMS.map((i) => i.href),
    ]
    for (const item of Object.values(NAV)) {
      expect(mobile).toContain(item.href)
      if (item !== NAV.notificacoes && item !== NAV.configuracoes)
        expect(sidebar).toContain(item.href)
    }
  })
})
