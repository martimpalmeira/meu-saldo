import { ArrowLeft } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { HistoryCard } from "@/components/settings/security/history-card"
import { PasswordCard } from "@/components/settings/security/password-card"
import { type SessionItem, SessionsCard } from "@/components/settings/security/sessions-card"
import { TwoFactorCard } from "@/components/settings/security/two-factor-card"
import { PageHeader } from "@/components/shared/page-header"
import { formatDateTime } from "@/lib/audit-labels"
import { describeDevice, parseUserAgent } from "@/lib/user-agent"
import { requireSession } from "@/server/auth/session"
import { getSignInMethods } from "@/server/data/accounts-auth"
import { listSecurityEvents } from "@/server/data/audit-log"
import { listActiveSessions } from "@/server/data/sessions"

export const metadata: Metadata = { title: "Segurança" }

export default async function SegurancaPage() {
  const { user, session } = await requireSession()
  const [methods, sessions, events] = await Promise.all([
    getSignInMethods(user.id),
    listActiveSessions(user.id),
    listSecurityEvents(user.id, 20),
  ])

  const sessionItems: SessionItem[] = sessions.map((s) => ({
    id: s.id,
    device: describeDevice(s.userAgent),
    mobile: parseUserAgent(s.userAgent).mobile,
    location: s.location,
    lastActive: formatDateTime(s.updatedAt),
    current: s.id === session.id,
  }))

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/configuracoes"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Configurações
      </Link>
      <PageHeader
        title="Segurança"
        description="Senha, verificação em duas etapas, aparelhos conectados e histórico."
      />
      <PasswordCard hasPassword={methods.hasPassword} />
      <TwoFactorCard enabled={Boolean(user.twoFactorEnabled)} hasPassword={methods.hasPassword} />
      <SessionsCard sessions={sessionItems} />
      <HistoryCard items={events} />
    </div>
  )
}
