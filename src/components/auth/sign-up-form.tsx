"use client"

import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import type { z } from "zod"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { authClient } from "@/lib/auth-client"
import { authErrorMessage } from "@/lib/auth-errors"
import { PASSWORD_MIN, signUpSchema } from "@/lib/validators/auth"
import { FormAlert } from "./form-alert"
import { GoogleButton, OrDivider } from "./google-button"
import { PasswordInput } from "./password-input"
import { PasswordStrengthMeter } from "./password-strength-meter"
import { pendingEmail } from "./pending-email"

type Values = z.input<typeof signUpSchema>

export function SignUpForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter()
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<Values>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "" },
    mode: "onTouched",
  })
  const { errors, isSubmitting } = form.formState
  const [password, name, email] = useWatch({
    control: form.control,
    name: ["password", "name", "email"],
  })

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null)
    const parsed = signUpSchema.parse(values)
    const { error } = await authClient.signUp.email({
      name: parsed.name,
      email: parsed.email,
      password: parsed.password,
      callbackURL: "/verificar-email/confirmado",
    })
    if (error) {
      setFormError(authErrorMessage(error))
      if (error.code === "PASSWORD_COMPROMISED") form.setFocus("password")
      return
    }
    pendingEmail.set(parsed.email)
    router.push("/verificar-email")
  })

  return (
    <div className="space-y-5">
      {googleEnabled ? (
        <>
          <GoogleButton next="/inicio" label="Criar conta com o Google" />
          <OrDivider />
        </>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <FieldGroup>
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="name">Como podemos te chamar?</FieldLabel>
            <Input
              id="name"
              autoComplete="given-name"
              autoFocus
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "name-error" : undefined}
              {...form.register("name")}
            />
            <FieldError id="name-error">{errors.name?.message}</FieldError>
          </Field>
          <Field data-invalid={!!errors.email}>
            <FieldLabel htmlFor="email">E-mail</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "email-error" : undefined}
              {...form.register("email")}
            />
            <FieldError id="email-error">{errors.email?.message}</FieldError>
          </Field>
          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">Crie uma senha</FieldLabel>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              aria-invalid={!!errors.password}
              aria-describedby="password-hint password-error"
              {...form.register("password")}
            />
            <FieldDescription id="password-hint">
              Pelo menos {PASSWORD_MIN} caracteres. Uma frase fácil de lembrar funciona bem.
            </FieldDescription>
            <PasswordStrengthMeter password={password ?? ""} context={[name ?? "", email ?? ""]} />
            <FieldError id="password-error">{errors.password?.message}</FieldError>
          </Field>
        </FieldGroup>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Criando sua conta..." : "Criar conta grátis"}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Ao criar sua conta, você concorda com os{" "}
        <Link href="/termos" className="font-medium text-foreground underline underline-offset-4">
          Termos de Uso
        </Link>{" "}
        e a{" "}
        <Link
          href="/privacidade"
          className="font-medium text-foreground underline underline-offset-4"
        >
          Política de Privacidade
        </Link>
        .
      </p>
    </div>
  )
}
