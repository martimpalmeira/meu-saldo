import { ArrowDownRight, ArrowUpRight, CalendarClock, Scale, Sprout, Wallet } from "lucide-react"
import type { Metadata } from "next"
import { QuickAddButton } from "@/components/forms/quick-add"
import { ComingSoon } from "@/components/shared/coming-soon"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"
import { StatCard } from "@/components/shared/stat-card"
import { requireSession } from "@/server/auth/session"
import { getTotalBalance } from "@/server/data/accounts"

export const metadata: Metadata = { title: "Início" }

export default async function InicioPage() {
  const { user } = await requireSession()
  const totalCents = await getTotalBalance(user.id)
  const firstName = user.name.trim().split(/\s+/)[0] ?? ""
  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `Olá, ${firstName}!` : "Olá!"}
        description="Este é o resumo do seu mês."
        actions={<ComingSoon phase="Fase 7" />}
      />
      <section
        aria-label="Resumo do mês"
        className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5"
      >
        <StatCard
          label="Saldo total"
          cents={totalCents}
          icon={Wallet}
          className="col-span-2 lg:col-span-1"
        />
        <StatCard label="Receitas do mês" cents={0} icon={ArrowUpRight} tone="positive" />
        <StatCard label="Despesas do mês" cents={0} icon={ArrowDownRight} tone="negative" />
        <StatCard label="Resultado do mês" cents={0} icon={Scale} />
        <StatCard
          label="Saldo previsto"
          cents={0}
          icon={CalendarClock}
          tone="highlight"
          hint="No fim do mês"
        />
      </section>
      <EmptyState
        icon={Sprout}
        title="Vamos começar?"
        description="Registre seu primeiro gasto ou receita. No celular, toque no botão + lá embaixo; no computador, aperte N."
        action={<QuickAddButton>Registrar agora</QuickAddButton>}
      />
    </div>
  )
}
