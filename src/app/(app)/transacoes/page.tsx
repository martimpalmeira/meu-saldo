import { Receipt } from "lucide-react"
import type { Metadata } from "next"
import { QuickAddButton } from "@/components/forms/quick-add"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Transações" }

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Transações"
        description="Tudo o que entrou e saiu, organizado por dia."
        actions={<ComingSoon phase="Fase 3" />}
      />
      <EmptyState
        icon={Receipt}
        title="Nenhuma transação por aqui ainda"
        description="Registre seu primeiro gasto ou receita. Leva só alguns segundos."
        action={<QuickAddButton />}
      />
    </div>
  )
}
