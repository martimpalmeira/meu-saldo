import { LOGO } from "./logo-geometry"

type IconVariant = "rounded" | "full-bleed" | "maskable"

/**
 * JSX for `next/og` ImageResponse: renders the brand mark as a raster icon.
 * - rounded: transparent corners (favicon-like, "any" purpose)
 * - full-bleed: solid square (Apple touch icon; iOS applies its own mask)
 * - maskable: extra padding so the mark stays inside the Android safe zone
 */
export function BrandIconImage({ size, variant }: { size: number; variant: IconVariant }) {
  const viewBox =
    variant === "maskable"
      ? "-18 -18 100 100"
      : variant === "full-bleed"
        ? "-7 -7 78 78"
        : LOGO.viewBox
  const strokeProps = {
    fill: "none",
    stroke: LOGO.stroke,
    strokeWidth: LOGO.strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        background: variant === "rounded" ? "transparent" : LOGO.brand,
      }}
    >
      <svg width={size} height={size} viewBox={viewBox}>
        {variant === "rounded" ? (
          <rect width="64" height="64" rx={LOGO.radius} fill={LOGO.brand} />
        ) : null}
        <path d={LOGO.trend} {...strokeProps} />
        <path d={LOGO.arrow} {...strokeProps} />
        <circle
          cx={LOGO.coinCenter.cx}
          cy={LOGO.coinCenter.cy}
          r={LOGO.coinCenter.r}
          fill={LOGO.coin}
        />
      </svg>
    </div>
  )
}
