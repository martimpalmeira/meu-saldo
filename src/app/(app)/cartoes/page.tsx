import { CreditCard } from "lucide-react"
import type { Metadata } from "next"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Cartões" }

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartões"
        description="Faturas, limite disponível e parcelas futuras."
        actions={<ComingSoon phase="Fase 4" />}
      />
      <EmptyState
        icon={CreditCard}
        title="Nenhum cartão cadastrado"
        description="Adicione seu cartão de crédito para acompanhar faturas e parcelamentos."
      />
    </div>
  )
}
