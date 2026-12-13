import { MailOpen } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AuthHeading } from "@/components/auth/auth-heading"
import { ResendVerification } from "@/components/auth/resend-verification"

export const metadata: Metadata = { title: "Confirme seu e-mail" }

export default function VerificarEmailPage() {
  return (
    <>
      <span className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary-soft-foreground">
        <MailOpen aria-hidden className="size-7" />
      </span>
      <AuthHeading
        title="Confira seu e-mail"
        description="Enviamos um link de confirmação. Abra o e-mail e toque em “Confirmar e-mail” para começar a usar o Meu Saldo."
      />
      <ul className="mb-6 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li>O link vale por 1 hora.</li>
        <li>Não chegou? Olhe a caixa de spam ou de promoções.</li>
      </ul>
      <ResendVerification />
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Já confirmou?{" "}
        <Link href="/entrar" className="font-semibold text-primary hover:underline">
          Entrar
        </Link>
      </p>
    </>
  )
}
