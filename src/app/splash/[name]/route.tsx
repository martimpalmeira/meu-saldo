import { ImageResponse } from "next/og"
import { notFound } from "next/navigation"
import { BrandIconImage } from "@/components/brand/icon-image"
import { SPLASH_SCREENS, splashName } from "@/lib/pwa/splash"

export function generateStaticParams() {
  return SPLASH_SCREENS.map((s) => ({ name: splashName(s) }))
}

/** iOS launch screen: the brand mark and name centered on the app background. */
export async function GET(_request: Request, ctx: RouteContext<"/splash/[name]">) {
  const { name } = await ctx.params
  const screen = SPLASH_SCREENS.find((s) => splashName(s) === name)
  if (!screen) notFound()
  const width = screen.width * screen.ratio
  const height = screen.height * screen.ratio
  const mark = Math.round(Math.min(width, height) * 0.26)
  return new ImageResponse(
    <div
      style={{
        width,
        height,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: mark * 0.22,
        background: "#F7F8F6",
        fontFamily: "sans-serif",
      }}
    >
      <BrandIconImage size={mark} variant="rounded" />
      <div style={{ display: "flex", fontSize: mark * 0.3, color: "#17201C", letterSpacing: -1 }}>
        <span style={{ color: "#5B6660" }}>Meu</span>
        <span style={{ marginLeft: mark * 0.09, fontWeight: 700 }}>Saldo</span>
      </div>
    </div>,
    { width, height },
  )
}
