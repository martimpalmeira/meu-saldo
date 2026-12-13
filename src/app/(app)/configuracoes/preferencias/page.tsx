import { CalendarClock, Palette } from "lucide-react"
import type { Metadata } from "next"
import { ThemeSwitcher } from "@/components/layout/theme-switcher"
import { SettingsBackLink } from "@/components/settings/back-link"
import { PreferencesForm } from "@/components/settings/preferences-form"
import { PageHeader } from "@/components/shared/page-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { requireSession } from "@/server/auth/session"
import { getPreferences } from "@/server/data/preferences"

export const metadata: Metadata = { title: "Preferências" }

export default async function PreferenciasPage() {
  const { user } = await requireSession()
  const prefs = await getPreferences(user.id)
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SettingsBackLink />
      <PageHeader title="Preferências" description="Aparência, fuso horário e calendário." />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette aria-hidden className="size-4 text-primary" />
            Aparência
          </CardTitle>
          <CardDescription>Tema claro, escuro ou o mesmo do seu aparelho.</CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeSwitcher />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock aria-hidden className="size-4 text-primary" />
            Data e hora
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PreferencesForm timezone={prefs.timezone} weekStartsOn={prefs.weekStartsOn} />
        </CardContent>
      </Card>
    </div>
  )
}
