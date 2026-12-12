import { cn } from "@/lib/utils"
import { LOGO } from "./logo-geometry"

type LogoMarkProps = React.ComponentProps<"svg"> & { title?: string }

/** The square brand symbol. Decorative by default; pass `title` to expose it to screen readers. */
export function LogoMark({ className, title, ...props }: LogoMarkProps) {
  return (
    <svg
      viewBox={LOGO.viewBox}
      className={cn("size-8 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      {...props}
    >
      {title ? <title>{title}</title> : null}
      <rect width="64" height="64" rx={LOGO.radius} fill={LOGO.brand} />
      <path
        d={LOGO.trend}
        fill="none"
        stroke={LOGO.stroke}
        strokeWidth={LOGO.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={LOGO.arrow}
        fill="none"
        stroke={LOGO.stroke}
        strokeWidth={LOGO.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle {...LOGO.coinCenter} fill={LOGO.coin} />
    </svg>
  )
}

/** Symbol + "Meu Saldo" wordmark. */
export function Logo({
  className,
  markClassName,
  hideWordmark = false,
}: {
  className?: string
  markClassName?: string
  hideWordmark?: boolean
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className={markClassName} title={hideWordmark ? "Meu Saldo" : undefined} />
      {hideWordmark ? null : (
        <span className="font-heading text-lg leading-none tracking-tight">
          <span className="font-medium text-muted-foreground">Meu</span>{" "}
          <span className="font-bold text-foreground">Saldo</span>
        </span>
      )}
    </span>
  )
}
