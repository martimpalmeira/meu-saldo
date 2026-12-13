import { Badge } from "@/components/ui/badge"
import type { InvoiceStatus } from "@/lib/invoice"
import { cn } from "@/lib/utils"

const LABELS: Record<InvoiceStatus, string> = {
  open: "Aberta",
  closed: "Fechada",
  paid: "Paga",
}

const STYLES: Record<InvoiceStatus, string> = {
  open: "border-primary/40 text-primary",
  closed: "border-warning/50 text-warning",
  paid: "border-positive/40 text-positive",
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return (
    <Badge variant="outline" className={cn("font-medium", STYLES[status])}>
      {LABELS[status]}
    </Badge>
  )
}
