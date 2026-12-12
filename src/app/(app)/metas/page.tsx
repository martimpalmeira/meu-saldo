import { Target } from "lucide-react"
import type { Metadata } from "next"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Metas" }

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Metas"
        description="Guarde dinheiro para o que importa para você."
        actions={<ComingSoon phase="Fase 6" />}
      />
      <EmptyState
        icon={Target}
        title="Nenhuma meta ainda"
        description="Crie uma meta, como uma viagem ou uma reserva de emergência, e acompanhe seu progresso."
      />
    </div>
  )
}
