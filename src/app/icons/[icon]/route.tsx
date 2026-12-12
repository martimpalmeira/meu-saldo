import { ImageResponse } from "next/og"
import { notFound } from "next/navigation"
import { BrandIconImage } from "@/components/brand/icon-image"

/** PWA icons generated from the brand mark: /icons/icon-192.png, /icons/icon-512.png, /icons/maskable-512.png */
const ICONS = {
  "icon-192.png": { size: 192, variant: "rounded" },
  "icon-512.png": { size: 512, variant: "rounded" },
  "maskable-512.png": { size: 512, variant: "maskable" },
} as const

type IconName = keyof typeof ICONS

export function generateStaticParams() {
  return Object.keys(ICONS).map((icon) => ({ icon }))
}

export async function GET(_request: Request, ctx: RouteContext<"/icons/[icon]">) {
  const { icon } = await ctx.params
  if (!(icon in ICONS)) notFound()
  const { size, variant } = ICONS[icon as IconName]
  return new ImageResponse(<BrandIconImage size={size} variant={variant} />, {
    width: size,
    height: size,
  })
}
