"use client"

import { BellOff, CheckCheck, ChartPie, CreditCard, Trophy } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { callAction } from "@/lib/offline/call-action"
import { markNotificationsReadAction } from "@/server/actions/planning"

export type NotificationRow = {
  id: string
  type: "budget" | "invoice_due" | "goal_achieved"
  title: string
  body: string
  link: string | null
  read: boolean
  /** Already formatted on the server, in the user's time zone. */
  when: string
}

const ICONS = {
  budget: { icon: ChartPie, tone: "bg-warning/15 text-warning" },
  invoice_due: { icon: CreditCard, tone: "bg-primary-soft text-primary-soft-foreground" },
  goal_achieved: { icon: Trophy, tone: "bg-highlight/25 text-foreground" },
} as const

/** List of alerts (spec 7.11): opening one marks it as read and goes to where it points. */
export function NotificationsView({ items }: { items: NotificationRow[] }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const unread = items.filter((i) => !i.read).length

  async function open(item: NotificationRow) {
    if (!item.read) await callAction(markNotificationsReadAction({ ids: [item.id] }))
    if (item.link) router.push(item.link as never)
    else router.refresh()
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={BellOff}
        title="Tudo em dia por aqui"
        description="Quando algo precisar da sua atenção, como um orçamento perto do limite ou uma fatura para vencer, avisamos aqui."
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground">
          {unread === 0
            ? "Nenhuma notificação nova."
            : unread === 1
              ? "1 notificação nova."
              : `${unread} notificações novas.`}
        </p>
        {unread > 0 ? (
          <Button
            variant="outline"
            disabled={pending}
            onClick={async () => {
              setPending(true)
              const result = await callAction(markNotificationsReadAction({ ids: null }))
              setPending(false)
              if (!result.ok) toast.error(result.error)
            }}
          >
            <CheckCheck aria-hidden data-icon="inline-start" />
            Marcar todas como lidas
          </Button>
        ) : null}
      </div>
      <Card className="gap-0 p-0">
        <ul className="divide-y">
          {items.map((item) => {
            const { icon: Icon, tone } = ICONS[item.type]
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => open(item)}
                  className={cn(
                    "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    !item.read && "bg-primary-soft/40",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      tone,
                    )}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block", !item.read && "font-semibold")}>
                      {item.read ? null : <span className="sr-only">Nova: </span>}
                      {item.title}
                    </span>
                    <span className="block text-sm text-muted-foreground">{item.body}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{item.when}</span>
                  </span>
                  {item.read ? null : (
                    <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-primary" />
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
