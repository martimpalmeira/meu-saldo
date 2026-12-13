"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { addDays, type IsoDate, monthBounds, monthOf } from "@/lib/dates"
import {
  periodBounds,
  periodLabel,
  type ReportPeriod,
  serializeReportPeriod,
  shiftPeriod,
} from "@/lib/report-period"
import { cn } from "@/lib/utils"

const KINDS = [
  { kind: "month", label: "Mês" },
  { kind: "quarter", label: "Trimestre" },
  { kind: "year", label: "Ano" },
  { kind: "custom", label: "Personalizado" },
] as const

const href = (period: ReportPeriod) => `/relatorios?${serializeReportPeriod(period)}`

/** Switches to `kind`, keeping the reference date of the period being viewed. */
function switchTo(kind: ReportPeriod["kind"], from: IsoDate, today: IsoDate): ReportPeriod {
  const ref = from > today ? today : from
  const month = monthOf(ref)
  const year = Number(month.slice(0, 4))
  switch (kind) {
    case "month":
      return { kind: "month", month }
    case "quarter":
      return {
        kind: "quarter",
        year,
        quarter: (Math.floor((Number(month.slice(5)) - 1) / 3) + 1) as 1 | 2 | 3 | 4,
      }
    case "year":
      return { kind: "year", year }
    case "custom":
      return {
        kind: "custom",
        from: monthBounds(month).start,
        to: addDays(monthBounds(month).start, 29),
      }
  }
}

/** Period selector (spec 8.1): month, quarter, year or a custom range, in the URL. */
export function PeriodPicker({ period, today }: { period: ReportPeriod; today: IsoDate }) {
  const router = useRouter()
  const { from, to } = periodBounds(period)
  const [range, setRange] = useState({ from, to })
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Tipo de período"
          className="flex flex-wrap gap-1 rounded-lg bg-muted p-1"
        >
          {KINDS.map((k) => (
            <Button
              key={k.kind}
              asChild
              size="sm"
              variant={period.kind === k.kind ? "default" : "ghost"}
              aria-current={period.kind === k.kind ? "page" : undefined}
            >
              <Link href={href(switchTo(k.kind, from, today)) as never}>{k.label}</Link>
            </Button>
          ))}
        </div>
        <nav aria-label="Período do relatório" className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label="Período anterior">
            <Link href={href(shiftPeriod(period, -1)) as never}>
              <ChevronLeft aria-hidden />
            </Link>
          </Button>
          <span className="min-w-36 px-1 text-center font-semibold">{periodLabel(period)}</span>
          <Button asChild variant="outline" size="icon" aria-label="Próximo período">
            <Link href={href(shiftPeriod(period, 1)) as never}>
              <ChevronRight aria-hidden />
            </Link>
          </Button>
        </nav>
      </div>
      {period.kind === "custom" ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!range.from || !range.to || range.from > range.to) {
              setError("Escolha uma data inicial antes da final.")
              return
            }
            setError(null)
            router.push(href({ kind: "custom", from: range.from, to: range.to }) as never)
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="report-from">De</Label>
            <Input
              id="report-from"
              type="date"
              value={range.from}
              onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="report-to">Até</Label>
            <Input
              id="report-to"
              type="date"
              value={range.to}
              onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
            />
          </div>
          <Button type="submit" variant="outline">
            Aplicar
          </Button>
          {error ? (
            <p role="alert" className={cn("w-full text-sm text-destructive")}>
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  )
}
