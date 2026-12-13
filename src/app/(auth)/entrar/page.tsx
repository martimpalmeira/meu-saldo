import type { Metadata } from "next"
import Link from "next/link"
import { AuthHeading } from "@/components/auth/auth-heading"
import { FormAlert } from "@/components/auth/form-alert"
import { SignInForm } from "@/components/auth/sign-in-form"
import { safeRedirectPath } from "@/lib/routes"
import { isGoogleEnabled } from "@/server/auth"
import { redirectIfSignedIn } from "@/server/auth/session"

export const metadata: Metadata = { title: "Entrar" }

export default async function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  await redirectIfSignedIn()
  const params = await searchParams
  const next = safeRedirectPath(typeof params.next === "string" ? params.next : null)
  const googleError = params.erro === "google"

  return (
    <>
      <AuthHeading
        title="Que bom te ver de novo!"
        description="Entre para ver como está o seu mês."
      />
      {googleError ? (
        <FormAlert className="mb-5">
          Não foi possível entrar com o Google. Tente de novo ou use seu e-mail e senha.
        </FormAlert>
      ) : null}
      <SignInForm next={next} googleEnabled={isGoogleEnabled} />
      <p className="mt-8 text-center text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-semibold text-primary hover:underline">
          Crie a sua grátis
        </Link>
      </p>
    </>
  )
}
