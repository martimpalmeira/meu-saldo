import { CircleAlert, History } from "lucide-react"
import { EmptyState } from "@/components/shared/empty-state"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ALERT_EVENTS, AUDIT_EVENT_LABELS, formatDateTime } from "@/lib/audit-labels"
import type { AuditEvent } from "@/server/db/schema/audit"

export type HistoryItem = {
  id: string
  event: AuditEvent
  device: string | null
  location: string | null
  createdAt: Date
}

export function HistoryCard({ items }: { items: HistoryItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <History aria-hidden className="size-4 text-primary" />
          Histórico de segurança
        </CardTitle>
        <CardDescription>
          Entradas na conta e mudanças importantes dos últimos tempos.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState
            icon={History}
            title="Nada por aqui ainda"
            description="Os eventos de segurança da sua conta vão aparecer aqui."
          />
        ) : (
          <ol className="divide-y">
            {items.map((item) => {
              const alert = ALERT_EVENTS.has(item.event)
              return (
                <li key={item.id} className="flex gap-3 py-3 text-sm">
                  {alert ? (
                    <CircleAlert
                      aria-label="Atenção"
                      className="mt-0.5 size-4 shrink-0 text-warning"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="mt-1.5 size-2 shrink-0 rounded-full bg-primary/60"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-medium">{AUDIT_EVENT_LABELS[item.event]}</p>
                    <p className="text-muted-foreground">
                      {[formatDateTime(item.createdAt), item.device, item.location]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
