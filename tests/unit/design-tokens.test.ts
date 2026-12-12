import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { contrastRatio, deltaE } from "@/lib/color-contrast"

/** Parses the light (:root, .light) and .dark variable blocks of globals.css. */
function readTheme(selectorStart: string): Record<string, string> {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8")
  const start = css.indexOf(selectorStart)
  if (start === -1) throw new Error(`Selector not found: ${selectorStart}`)
  const block = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start))
  const vars: Record<string, string> = {}
  for (const match of block.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    vars[match[1]!] = match[2]!.trim()
  }
  const resolve = (value: string, depth = 0): string => {
    const ref = /^var\(--([\w-]+)\)$/.exec(value)
    if (!ref || depth > 5) return value
    return resolve(vars[ref[1]!] ?? value, depth + 1)
  }
  return Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, resolve(v)]))
}

const THEMES = {
  light: readTheme(":root,\n.light {"),
  dark: readTheme(".dark {"),
}

const CATEGORY_TOKENS = Array.from({ length: 12 }, (_, i) => `cat-${i + 1}`)

// [foreground, background, minimum ratio]
const PAIRS: [string, string, number][] = [
  ["foreground", "background", 4.5],
  ["foreground", "card", 4.5],
  ["muted-foreground", "background", 4.5],
  ["muted-foreground", "card", 4.5],
  ["muted-foreground", "muted", 4.5],
  ["primary", "background", 4.5],
  ["primary", "card", 4.5],
  ["primary-foreground", "primary", 4.5],
  ["primary-soft-foreground", "primary-soft", 4.5],
  ["highlight-foreground", "highlight", 4.5],
  ["positive", "background", 4.5],
  ["positive", "card", 4.5],
  ["negative", "background", 4.5],
  ["negative", "card", 4.5],
  ["warning", "background", 4.5],
  ["warning", "card", 4.5],
  ["destructive", "card", 4.5],
  ["sidebar-foreground", "sidebar", 4.5],
  ["sidebar-accent-foreground", "sidebar-accent", 4.5],
  ["sidebar-primary-foreground", "sidebar-primary", 4.5],
  // Non-text UI (WCAG 1.4.11): input borders and focus ring need 3:1.
  ["input", "card", 3],
  ["input", "background", 3],
  ["ring", "background", 3],
  ...CATEGORY_TOKENS.flatMap((cat): [string, string, number][] => [
    [cat, "card", 4.5],
    [cat, "background", 4.5],
  ]),
]

describe.each(Object.entries(THEMES))("design tokens (%s theme)", (_name, vars) => {
  it.each(PAIRS)("%s on %s meets %s:1", (fg, bg, min) => {
    const a = vars[fg]
    const b = vars[bg]
    expect(a, `missing --${fg}`).toMatch(/^#[0-9a-f]{6}$/i)
    expect(b, `missing --${bg}`).toMatch(/^#[0-9a-f]{6}$/i)
    expect(contrastRatio(a!, b!)).toBeGreaterThanOrEqual(min)
  })

  it("has 12 distinguishable category colors", () => {
    const colors = CATEGORY_TOKENS.map((t) => vars[t]!)
    expect(new Set(colors).size).toBe(12)
    for (let i = 0; i < colors.length; i++) {
      for (let j = i + 1; j < colors.length; j++) {
        expect(
          deltaE(colors[i]!, colors[j]!),
          `${CATEGORY_TOKENS[i]} vs ${CATEGORY_TOKENS[j]}`,
        ).toBeGreaterThanOrEqual(15)
      }
    }
  })
})
