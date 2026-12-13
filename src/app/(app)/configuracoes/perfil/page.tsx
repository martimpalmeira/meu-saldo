import type { Metadata } from "next"
import { SettingsBackLink } from "@/components/settings/back-link"
import { EmailCard, ProfileCard } from "@/components/settings/profile/profile-forms"
import { PageHeader } from "@/components/shared/page-header"
import { requireSession } from "@/server/auth/session"

export const metadata: Metadata = { title: "Perfil" }

export default async function PerfilPage({ searchParams }: PageProps<"/configuracoes/perfil">) {
  const { user } = await requireSession()
  const params = await searchParams
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <SettingsBackLink />
      <PageHeader title="Perfil" description="Seu nome, foto e e-mail." />
      <ProfileCard name={user.name} image={user.image ?? null} />
      <EmailCard email={user.email} confirmation={params.email === "confirmacao"} />
    </div>
  )
}
