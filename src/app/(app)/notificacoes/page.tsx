import { BellOff } from "lucide-react"
import type { Metadata } from "next"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Notificações" }

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Notificações"
        description="Alertas de orçamento, faturas e metas."
        actions={<ComingSoon phase="Fase 6" />}
      />
      <EmptyState
        icon={BellOff}
        title="Tudo em dia por aqui"
        description="Quando algo precisar da sua atenção, como uma fatura perto do vencimento, avisamos aqui."
      />
    </div>
  )
}
