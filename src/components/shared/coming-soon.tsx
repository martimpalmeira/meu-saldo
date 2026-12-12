import { Sparkles } from "lucide-react"
import { Badge } from "@/components/ui/badge"

/** Marks a section whose features arrive in a later phase. */
export function ComingSoon({ phase }: { phase: string }) {
  return (
    <Badge variant="secondary" className="gap-1 bg-primary-soft text-primary-soft-foreground">
      <Sparkles aria-hidden />
      Em construção · {phase}
    </Badge>
  )
}
