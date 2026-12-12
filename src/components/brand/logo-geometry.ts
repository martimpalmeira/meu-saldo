/**
 * Single source of truth for the Meu Saldo mark (64x64 grid).
 * Used by the React logo, the SVG favicon and the generated PNG icons (PWA, Apple).
 */
export const LOGO = {
  viewBox: "0 0 64 64",
  radius: 16,
  brand: "#12805C",
  brandDark: "#0E6B4D",
  stroke: "#FFFFFF",
  coin: "#F2A93B",
  /** Ascending trend line. */
  trend: "M15 44 L27 32 L35 39 L48.5 25.5",
  /** Arrow head at the end of the trend line. */
  arrow: "M38.5 24.5 H49.5 V35.5",
  coinCenter: { cx: 15, cy: 44, r: 5 },
  strokeWidth: 5.5,
} as const
