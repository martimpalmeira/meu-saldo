import type { Metadata } from "next"
import Link from "next/link"
import { AuthHeading } from "@/components/auth/auth-heading"
import { SignUpForm } from "@/components/auth/sign-up-form"
import { isGoogleEnabled } from "@/server/auth"
import { redirectIfSignedIn } from "@/server/auth/session"

export const metadata: Metadata = { title: "Criar conta" }

export default async function CadastroPage() {
  await redirectIfSignedIn()
  return (
    <>
      <AuthHeading
        title="Crie sua conta"
        description="Leva menos de um minuto. Depois é só confirmar seu e-mail."
      />
      <SignUpForm googleEnabled={isGoogleEnabled} />
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-semibold text-primary hover:underline">
          Entrar
        </Link>
      </p>
    </>
  )
}
