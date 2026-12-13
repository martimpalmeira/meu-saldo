import path from "node:path"
import { Font } from "@react-pdf/renderer"

/** Light theme tokens (globals.css). The PDF is always light: it is meant for paper. */
export const PDF = {
  primary: "#12805C",
  primarySoft: "#E6F4EE",
  highlight: "#F2A93B",
  text: "#17201C",
  muted: "#5B6660",
  border: "#E4E7E3",
  surface: "#FFFFFF",
  background: "#F7F8F6",
  positive: "#15803D",
  negative: "#C93C3C",
  warning: "#B7791F",
  income: "#2563EB",
  expense: "#C2410C",
  /** Light fill for expense bars: next to the solid income bars they stay apart in grayscale. */
  expenseSoft: "#F6D5C4",
} as const

/** Category colors (light theme, `--cat-1`…`--cat-12`); categories store the key. */
export const CATEGORY_HEX: Record<number, string> = {
  1: "#2563EB",
  2: "#7C3AED",
  3: "#A21CAF",
  4: "#BE185D",
  5: "#DC2626",
  6: "#C2410C",
  7: "#A16207",
  8: "#4D7C0F",
  9: "#15803D",
  10: "#0F766E",
  11: "#0E7490",
  12: "#78716C",
}

export const FONT = "PlusJakartaSans"

const FONT_DIR = path.join(process.cwd(), "node_modules/@fontsource/plus-jakarta-sans/files")
let registered = false

/** Registers the brand font once (latin subset: Portuguese accents, "−", arrows, nbsp). */
export function registerFonts() {
  if (registered) return
  Font.register({
    family: FONT,
    fonts: [400, 500, 600, 700].map((fontWeight) => ({
      src: path.join(FONT_DIR, `plus-jakarta-sans-latin-${fontWeight}-normal.woff`),
      fontWeight,
    })),
  })
  // Never split words with hyphens (Portuguese text, amounts).
  Font.registerHyphenationCallback((word) => [word])
  registered = true
}
