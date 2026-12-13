import { ShieldCheck } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AuthHeading } from "@/components/auth/auth-heading"
import { TwoFactorForm } from "@/components/auth/two-factor-form"
import { safeRedirectPath } from "@/lib/routes"
import { redirectIfSignedIn } from "@/server/auth/session"

export const metadata: Metadata = { title: "Verificação em duas etapas" }

export default async function VerificacaoDoisFatoresPage({
  searchParams,
}: PageProps<"/verificacao-2fa">) {
  await redirectIfSignedIn()
  const params = await searchParams
  const next = safeRedirectPath(typeof params.next === "string" ? params.next : null)
  return (
    <>
      <span className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-foreground">
        <ShieldCheck aria-hidden className="size-7" />
      </span>
      <AuthHeading
        title="Só mais uma etapa"
        description="Sua conta tem verificação em duas etapas. Confirme que é você."
      />
      <TwoFactorForm next={next} />
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Perdeu o acesso ao aplicativo e aos códigos?{" "}
        <Link href="/entrar" className="font-semibold text-primary hover:underline">
          Voltar
        </Link>
      </p>
    </>
  )
}
