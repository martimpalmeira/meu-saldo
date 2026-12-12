import { Repeat } from "lucide-react"
import type { Metadata } from "next"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Recorrentes" }

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Recorrentes"
        description="Contas fixas e lançamentos que se repetem."
        actions={<ComingSoon phase="Fase 5" />}
      />
      <EmptyState
        icon={Repeat}
        title="Nenhum lançamento recorrente"
        description="Cadastre aluguel, assinaturas e salário uma vez só. Nós lembramos você todo mês."
      />
    </div>
  )
}
