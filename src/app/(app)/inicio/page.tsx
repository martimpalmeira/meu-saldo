import { ChevronLeft, ChevronRight } from "lucide-react"
import { InstallBanner } from "@/components/pwa/install-banner"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import {
  BudgetsSection,
  CardsSection,
  CategoriesSection,
  GoalsSection,
  InsightsSection,
  RecentSection,
  SectionSkeleton,
  SummarySection,
  SummarySkeleton,
  UpcomingSection,
} from "@/components/dashboard/sections"
import { Button } from "@/components/ui/button"
import { addMonths, formatMonthLabel, isIsoMonth, monthOf, todayInTimeZone } from "@/lib/dates"
import { requireSession } from "@/server/auth/session"
import { getPreferences } from "@/server/data/preferences"
import { syncRecurrences } from "@/server/data/recurrences"

export const metadata: Metadata = { title: "Início" }

/** "Bom dia" / "Boa tarde" / "Boa noite" by the hour in the user's time zone. */
function greeting(timeZone: string, now = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(now),
  )
  if (hour >= 5 && hour < 12) return "Bom dia"
  if (hour >= 12 && hour < 18) return "Boa tarde"
  return "Boa noite"
}

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1)

export default async function InicioPage({ searchParams }: PageProps<"/inicio">) {
  const { user } = await requireSession()
  const [prefs, params] = await Promise.all([getPreferences(user.id), searchParams])
  const today = todayInTimeZone(prefs.timezone)
  // Recurring occurrences due today appear even before the daily cron runs.
  await syncRecurrences(user.id, today)
  const current = monthOf(today)
  const asked = typeof params.mes === "string" ? params.mes : null
  const month = asked && isIsoMonth(asked) ? asked : current
  const firstName = user.name.trim().split(/\s+/)[0] ?? ""
  const props = { userId: user.id, month, today }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl md:text-3xl">
            {greeting(prefs.timezone)}
            {firstName ? `, ${firstName}` : ""}!
          </h1>
          <p className="text-sm text-muted-foreground md:text-base">
            {month === current
              ? "Este é o resumo do seu mês."
              : "Você está vendo um mês passado ou futuro."}
          </p>
        </div>
        <nav aria-label="Mês do resumo" className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label="Mês anterior">
            <Link href={`/inicio?mes=${addMonths(month, -1)}`}>
              <ChevronLeft aria-hidden />
            </Link>
          </Button>
          <span className="min-w-40 text-center font-semibold">
            {upperFirst(formatMonthLabel(month))}
          </span>
          <Button asChild variant="outline" size="icon" aria-label="Próximo mês">
            <Link href={`/inicio?mes=${addMonths(month, 1)}`}>
              <ChevronRight aria-hidden />
            </Link>
          </Button>
          {month !== current ? (
            <Button asChild variant="ghost">
              <Link href="/inicio">Mês atual</Link>
            </Button>
          ) : null}
        </nav>
      </div>

      <InstallBanner />
      <Suspense fallback={<SummarySkeleton />}>
        <SummarySection {...props} />
      </Suspense>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0 space-y-6">
          <Suspense fallback={<SectionSkeleton lines={4} />}>
            <CategoriesSection {...props} />
          </Suspense>
          <Suspense fallback={<SectionSkeleton />}>
            <BudgetsSection {...props} />
          </Suspense>
          <Suspense fallback={<SectionSkeleton lines={5} />}>
            <RecentSection {...props} />
          </Suspense>
        </div>
        <div className="min-w-0 space-y-6">
          <Suspense fallback={<SectionSkeleton />}>
            <InsightsSection {...props} />
          </Suspense>
          <Suspense fallback={<SectionSkeleton lines={4} />}>
            <UpcomingSection {...props} />
          </Suspense>
          <Suspense fallback={<SectionSkeleton lines={2} />}>
            <CardsSection {...props} />
          </Suspense>
          <Suspense fallback={<SectionSkeleton lines={3} />}>
            <GoalsSection {...props} />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
