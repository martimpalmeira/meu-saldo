import { ChartColumnBig } from "lucide-react"
import type { Metadata } from "next"
import { QuickAddButton } from "@/components/forms/quick-add"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Relatórios" }

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        description="Entenda para onde vai o seu dinheiro."
        actions={<ComingSoon phase="Fase 7" />}
      />
      <EmptyState
        icon={ChartColumnBig}
        title="Seus relatórios aparecem aqui"
        description="Assim que você registrar algumas transações, mostramos gráficos, comparativos e dicas."
        action={<QuickAddButton />}
      />
    </div>
  )
}
