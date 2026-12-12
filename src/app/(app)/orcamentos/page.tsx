import { ChartPie } from "lucide-react"
import type { Metadata } from "next"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Orçamentos" }

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Orçamentos"
        description="Defina quanto quer gastar em cada categoria no mês."
        actions={<ComingSoon phase="Fase 6" />}
      />
      <EmptyState
        icon={ChartPie}
        title="Nenhum orçamento para este mês"
        description="Planeje o mês: escolha um valor para cada categoria e acompanhe quanto ainda pode gastar."
      />
    </div>
  )
}
