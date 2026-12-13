import { CircleAlert, CircleCheck } from "lucide-react"
import { cn } from "@/lib/utils"

/** Inline message for form results. Announced to screen readers. */
export function FormAlert({
  tone = "error",
  children,
  className,
}: {
  tone?: "error" | "success"
  children: React.ReactNode
  className?: string
}) {
  const Icon = tone === "error" ? CircleAlert : CircleCheck
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-2.5 rounded-lg border px-3 py-2.5 text-sm",
        tone === "error"
          ? "border-negative/30 bg-negative/8 text-negative"
          : "border-positive/30 bg-positive/8 text-positive",
        className,
      )}
    >
      <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div className="text-foreground">{children}</div>
    </div>
  )
}
