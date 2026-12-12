import { Landmark } from "lucide-react"
import type { Metadata } from "next"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"

export const metadata: Metadata = { title: "Contas" }

export default function Page() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas"
        description="Seus bancos, carteira e investimentos em um só lugar."
        actions={<ComingSoon phase="Fase 2" />}
      />
      <EmptyState
        icon={Landmark}
        title="Você ainda não tem contas"
        description="Cadastre a conta do seu banco ou a sua carteira para acompanhar o saldo."
      />
    </div>
  )
}
