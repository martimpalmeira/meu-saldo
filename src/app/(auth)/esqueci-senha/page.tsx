import { ArrowLeft } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { AuthHeading } from "@/components/auth/auth-heading"
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form"

export const metadata: Metadata = { title: "Esqueci minha senha" }

export default function EsqueciSenhaPage() {
  return (
    <>
      <AuthHeading
        title="Esqueceu a senha?"
        description="Sem problema. Informe seu e-mail e enviamos um link para você criar uma nova."
      />
      <ForgotPasswordForm />
      <Link
        href="/entrar"
        className="mt-8 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Voltar para entrar
      </Link>
    </>
  )
}
