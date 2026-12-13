import { ChartColumnBig } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"
import { QuickAddButton } from "@/components/forms/quick-add"
import { PeriodPicker } from "@/components/reports/period-picker"
import { ReportView } from "@/components/reports/report-view"
import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { type IsoDate, todayInTimeZone } from "@/lib/dates"
import { parseReportPeriod, type ReportPeriod, serializeReportPeriod } from "@/lib/report-period"
import { requireSession } from "@/server/auth/session"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"
import { getReport } from "@/server/reports/report"

export const metadata: Metadata = { title: "Relatórios" }

async function Report({
  userId,
  period,
  today,
}: {
  userId: string
  period: ReportPeriod
  today: IsoDate
}) {
  const report = await getReport(userId, period, today)
  if (!report.hasData) {
    return (
      <EmptyState
        icon={ChartColumnBig}
        title="Nada neste período"
        description="Quando houver receitas ou despesas no período, mostramos gráficos, comparativos e dicas aqui."
        action={<QuickAddButton />}
      />
    )
  }
  return <ReportView report={report} today={today} />
}

function ReportSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Carregando relatório">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-48 rounded-xl" />
      <Skeleton className="h-80 rounded-xl" />
      <Skeleton className="h-80 rounded-xl" />
    </div>
  )
}

export default async function RelatoriosPage({ searchParams }: PageProps<"/relatorios">) {
  const { user } = await requireSession()
  const [prefs, params] = await Promise.all([getPreferences(user.id), searchParams])
  const today = todayInTimeZone(prefs.timezone)
  await syncRecurrences(user.id, today)
  const period = parseReportPeriod(params, today)

  return (
    <div className="space-y-6">
      <PageHeader title="Relatórios" description="Entenda para onde vai o seu dinheiro." />
      <PeriodPicker key={`picker:${serializeReportPeriod(period)}`} period={period} today={today} />
      <Suspense key={`report:${serializeReportPeriod(period)}`} fallback={<ReportSkeleton />}>
        <Report userId={user.id} period={period} today={today} />
      </Suspense>
    </div>
  )
}
