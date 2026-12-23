"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { KeyRound } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { type z } from "zod"
import { FormAlert } from "@/components/auth/form-alert"
import { PasswordInput } from "@/components/auth/password-input"
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { changePasswordSchema, setPasswordSchema } from "@/lib/validators/auth"
import { callAction } from "@/lib/offline/call-action"
import { changePasswordAction, setPasswordAction } from "@/server/actions/security"

type ChangeValues = z.input<typeof changePasswordSchema>
type SetValues = z.input<typeof setPasswordSchema>

function ChangePasswordForm() {
  const router = useRouter()
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<ChangeValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirm: "" },
    mode: "onTouched",
  })
  const { errors, isSubmitting } = form.formState
  const newPassword = useWatch({ control: form.control, name: "newPassword" })

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null)
    const result = await callAction(changePasswordAction(values))
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    form.reset()
    router.refresh()
    toast.success("Senha alterada. Encerramos os acessos nos outros aparelhos.")
  })

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <FieldGroup className="max-w-md">
        <Field data-invalid={!!errors.currentPassword}>
          <FieldLabel htmlFor="currentPassword">Senha atual</FieldLabel>
          <PasswordInput
            id="currentPassword"
            autoComplete="current-password"
            aria-invalid={!!errors.currentPassword}
            {...form.register("currentPassword")}
          />
          <FieldError>{errors.currentPassword?.message}</FieldError>
        </Field>
        <Field data-invalid={!!errors.newPassword}>
          <FieldLabel htmlFor="newPassword">Nova senha</FieldLabel>
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            aria-invalid={!!errors.newPassword}
            {...form.register("newPassword")}
          />
          <PasswordStrengthMeter password={newPassword ?? ""} />
          <FieldError>{errors.newPassword?.message}</FieldError>
        </Field>
        <Field data-invalid={!!errors.confirm}>
          <FieldLabel htmlFor="confirm">Repita a nova senha</FieldLabel>
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            aria-invalid={!!errors.confirm}
            {...form.register("confirm")}
          />
          <FieldError>{errors.confirm?.message}</FieldError>
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Salvando..." : "Trocar senha"}
      </Button>
    </form>
  )
}

function SetPasswordForm() {
  const router = useRouter()
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<SetValues>({
    resolver: zodResolver(setPasswordSchema),
    defaultValues: { newPassword: "", confirm: "" },
    mode: "onTouched",
  })
  const { errors, isSubmitting } = form.formState
  const newPassword = useWatch({ control: form.control, name: "newPassword" })

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null)
    const result = await callAction(setPasswordAction(values))
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    form.reset()
    router.refresh()
    toast.success("Senha criada. Agora você também pode entrar com e-mail e senha.")
  })

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}
      <FieldGroup className="max-w-md">
        <Field data-invalid={!!errors.newPassword}>
          <FieldLabel htmlFor="newPassword">Nova senha</FieldLabel>
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            aria-invalid={!!errors.newPassword}
            {...form.register("newPassword")}
          />
          <PasswordStrengthMeter password={newPassword ?? ""} />
          <FieldError>{errors.newPassword?.message}</FieldError>
        </Field>
        <Field data-invalid={!!errors.confirm}>
          <FieldLabel htmlFor="confirm">Repita a senha</FieldLabel>
          <PasswordInput
            id="confirm"
            autoComplete="new-password"
            aria-invalid={!!errors.confirm}
            {...form.register("confirm")}
          />
          <FieldError>{errors.confirm?.message}</FieldError>
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Salvando..." : "Criar senha"}
      </Button>
    </form>
  )
}

export function PasswordCard({ hasPassword }: { hasPassword: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound aria-hidden className="size-4 text-primary" />
          {hasPassword ? "Trocar senha" : "Criar uma senha"}
        </CardTitle>
        <CardDescription>
          {hasPassword
            ? "Ao trocar a senha, encerramos os acessos nos outros aparelhos e avisamos você por e-mail."
            : "Você entra com o Google. Criar uma senha permite entrar também com e-mail e ativar a verificação em duas etapas."}
        </CardDescription>
      </CardHeader>
      <CardContent>{hasPassword ? <ChangePasswordForm /> : <SetPasswordForm />}</CardContent>
    </Card>
  )
}
