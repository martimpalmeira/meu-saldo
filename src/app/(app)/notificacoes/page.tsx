import type { Metadata } from "next"
import { NotificationsView } from "@/components/notifications/notifications-view"
import { PageHeader } from "@/components/shared/page-header"
import { requireSession } from "@/server/auth/session"
import { listNotifications } from "@/server/data/notifications"
import { getPreferences } from "@/server/data/preferences"

export const metadata: Metadata = { title: "Notificações" }

export default async function NotificacoesPage() {
  const { user } = await requireSession()
  const [prefs, items] = await Promise.all([getPreferences(user.id), listNotifications(user.id)])
  const format = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: prefs.timezone,
  })
  return (
    <div className="space-y-6">
      <PageHeader title="Notificações" description="Alertas de orçamento, faturas e metas." />
      <NotificationsView
        items={items.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          body: n.body,
          link: n.link,
          read: n.readAt !== null,
          when: format.format(n.createdAt).replace(", ", " às "),
        }))}
      />
    </div>
  )
}
