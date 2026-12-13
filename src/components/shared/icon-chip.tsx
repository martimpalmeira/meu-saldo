import { createElement } from "react"
import { colorOf } from "@/lib/catalog/colors"
import { iconOf } from "@/lib/catalog/icons"
import { cn } from "@/lib/utils"

const SIZES = {
  sm: { box: "size-8 rounded-lg", icon: "size-4" },
  md: { box: "size-10 rounded-xl", icon: "size-5" },
  lg: { box: "size-12 rounded-xl", icon: "size-6" },
} as const

/** Category/account icon on a soft tinted square. Decorative: pair it with a text label. */
export function IconChip({
  icon,
  color,
  size = "md",
  className,
}: {
  icon: string
  color: number
  size?: keyof typeof SIZES
  className?: string
}) {
  const c = colorOf(color)
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center",
        SIZES[size].box,
        c.soft,
        c.text,
        className,
      )}
    >
      {createElement(iconOf(icon), { className: SIZES[size].icon })}
    </span>
  )
}
