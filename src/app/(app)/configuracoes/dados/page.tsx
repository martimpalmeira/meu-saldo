import type { Metadata } from "next"
import { SettingsBackLink } from "@/components/settings/back-link"
import { DeleteAccountCard, ExportDataCard } from "@/components/settings/data/data-cards"
import { PageHeader } from "@/components/shared/page-header"
import { todayInTimeZone } from "@/lib/dates"
import { userDataZipName } from "@/lib/export/file-names"
import { requireSession } from "@/server/auth/session"
import { getSignInMethods } from "@/server/data/accounts-auth"
import { getPreferences } from "@/server/data/preferences"

export const metadata: Metadata = { title: "Seus dados" }

export default async function DadosPage() {
  const { user } = await requireSession()
  const [prefs, methods] = await Promise.all([getPreferences(user.id), getSignInMethods(user.id)])
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SettingsBackLink />
      <PageHeader
        title="Seus dados"
        description="Os dados são seus: leve uma cópia ou apague tudo quando quiser (LGPD)."
      />
      <ExportDataCard fallbackName={userDataZipName(todayInTimeZone(prefs.timezone))} />
      <DeleteAccountCard
        hasPassword={methods.hasPassword}
        twoFactorEnabled={!!user.twoFactorEnabled}
      />
    </div>
  )
}
