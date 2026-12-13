"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { authClient } from "@/lib/auth-client"
import { authErrorMessage } from "@/lib/auth-errors"
import { signInSchema } from "@/lib/validators/auth"
import type { z } from "zod"
import { FormAlert } from "./form-alert"
import { GoogleButton, OrDivider } from "./google-button"
import { PasswordInput } from "./password-input"
import { pendingEmail } from "./pending-email"

type Values = z.input<typeof signInSchema>

export function SignInForm({ next, googleEnabled }: { next: string; googleEnabled: boolean }) {
  const router = useRouter()
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<Values>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
    mode: "onTouched",
  })
  const { errors, isSubmitting } = form.formState

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null)
    const parsed = signInSchema.parse(values)
    const { data, error } = await authClient.signIn.email({
      email: parsed.email,
      password: parsed.password,
      rememberMe: true,
      // Used by the verification e-mail re-sent when the address is not confirmed yet.
      callbackURL: "/verificar-email/confirmado",
    })
    if (error) {
      if (error.status === 403) {
        pendingEmail.set(parsed.email)
        router.push("/verificar-email")
        return
      }
      setFormError(authErrorMessage(error))
      form.resetField("password")
      form.setFocus("password")
      return
    }
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
      router.push(`/verificacao-2fa?next=${encodeURIComponent(next)}`)
      return
    }
    router.replace(next as Parameters<typeof router.replace>[0])
    router.refresh()
  })

  return (
    <div className="space-y-5">
      {googleEnabled ? (
        <>
          <GoogleButton next={next} />
          <OrDivider />
        </>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <FieldGroup>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">E-mail</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              autoFocus
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "email-error" : undefined}
              {...form.register("email")}
            />
            <FieldError id="email-error">{errors.email?.message}</FieldError>
          </Field>
          <Field data-invalid={!!errors.password}>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="password">Senha</FieldLabel>
              <Link
                href="/esqueci-senha"
                className="text-sm font-medium text-primary hover:underline"
              >
                Esqueci minha senha
              </Link>
            </div>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-error" : undefined}
              {...form.register("password")}
            />
            <FieldError id="password-error">{errors.password?.message}</FieldError>
          </Field>
        </FieldGroup>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Entrando..." : "Entrar"}
        </Button>
      </form>
    </div>
  )
}
