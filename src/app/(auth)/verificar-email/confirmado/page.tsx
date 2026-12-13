import { PartyPopper } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AuthHeading } from "@/components/auth/auth-heading"
import { FormAlert } from "@/components/auth/form-alert"
import { Button } from "@/components/ui/button"
import { getSession } from "@/server/auth/session"

export const metadata: Metadata = { title: "E-mail confirmado", referrer: "no-referrer" }

/** Landing page of the verification link (Better Auth redirects here, with ?error= on failure). */
export default async function EmailConfirmadoPage({
  searchParams,
}: PageProps<"/verificar-email/confirmado">) {
  const params = await searchParams
  const failed = typeof params.error === "string"
  const session = failed ? null : await getSession()

  if (failed) {
    return (
      <>
        <AuthHeading title="Não deu para confirmar" />
        <div className="space-y-4">
          <FormAlert>
            Este link expirou ou já foi usado. Entre com seu e-mail e senha: enviaremos um link
            novo.
          </FormAlert>
          <Button asChild size="lg" className="w-full">
            <Link href="/entrar">Entrar</Link>
          </Button>
        </div>
      </>
    )
  }

  return (
    <>
      <span className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-highlight/25 text-foreground">
        <PartyPopper aria-hidden className="size-7" />
      </span>
      <AuthHeading
        title="E-mail confirmado!"
        description={
          session
            ? `Tudo pronto, ${session.user.name.split(" ")[0]}. Vamos organizar suas finanças?`
            : "Tudo pronto. Agora é só entrar."
        }
      />
      <Button asChild size="lg" className="w-full">
        <Link href={session ? "/inicio" : "/entrar"}>{session ? "Começar" : "Entrar"}</Link>
      </Button>
    </>
  )
}
