import { Tags } from "lucide-react"
import type { Metadata } from "next"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Categorias" }

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Categorias"
        description="Organize seus gastos e receitas do seu jeito."
        actions={<ComingSoon phase="Fase 2" />}
      />
      <EmptyState
        icon={Tags}
        title="Suas categorias aparecem aqui"
        description="Ao criar sua conta, já deixamos categorias prontas. Você pode renomear, mudar cores e criar novas."
      />
    </div>
  )
}
