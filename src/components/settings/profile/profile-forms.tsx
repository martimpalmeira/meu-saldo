"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Mail, UserRound } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"
import { FormAlert } from "@/components/auth/form-alert"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { emailSchema } from "@/lib/validators/auth"
import { profileSchema } from "@/lib/validators/finance"
import { callAction } from "@/lib/offline/call-action"
import { requestEmailChangeAction, updateProfileAction } from "@/server/actions/profile"

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase()
}

export function ProfileCard({ name, image }: { name: string; image: string | null }) {
  const router = useRouter()
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<z.input<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name },
  })
  const { errors, isSubmitting, isDirty } = form.formState

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <UserRound aria-hidden className="size-4 text-primary" />
          Seus dados
        </CardTitle>
        <CardDescription>Como você aparece no Meu Saldo.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="space-y-5"
          onSubmit={form.handleSubmit(async (values) => {
            setFormError(null)
            const result = await callAction(updateProfileAction(values))
            if (!result.ok) {
              setFormError(result.error)
              return
            }
            form.reset(values)
            router.refresh()
            toast.success("Nome atualizado.")
          })}
        >
          {formError ? <FormAlert>{formError}</FormAlert> : null}
          <div className="flex items-center gap-4">
            <Avatar className="size-16">
              {image ? <AvatarImage src={image} alt="" referrerPolicy="no-referrer" /> : null}
              <AvatarFallback className="bg-primary-soft text-lg font-semibold text-primary-soft-foreground">
                {initials(name) || "?"}
              </AvatarFallback>
            </Avatar>
            <p className="text-sm text-muted-foreground">
              {image
                ? "Sua foto vem da sua conta Google."
                : "Entrando com o Google, sua foto aparece aqui automaticamente."}
            </p>
          </div>
          <Field data-invalid={!!errors.name} className="max-w-md">
            <FieldLabel htmlFor="profile-name">Nome</FieldLabel>
            <Input
              id="profile-name"
              autoComplete="name"
              aria-invalid={!!errors.name}
              {...form.register("name")}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </Field>
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? "Salvando..." : "Salvar nome"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

const emailChangeSchema = z.object({ newEmail: emailSchema })

export function EmailCard({ email, confirmation }: { email: string; confirmation: boolean }) {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const form = useForm<
    z.input<typeof emailChangeSchema>,
    unknown,
    z.output<typeof emailChangeSchema>
  >({
    resolver: zodResolver(emailChangeSchema),
    defaultValues: { newEmail: "" },
  })
  const { errors, isSubmitting } = form.formState

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Mail aria-hidden className="size-4 text-primary" />
          E-mail
        </CardTitle>
        <CardDescription>
          Seu e-mail atual é <strong className="text-foreground">{email}</strong>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {confirmation ? (
          <FormAlert tone="success">
            Se você acabou de confirmar pelo e-mail antigo, agora abra o link que enviamos para o
            novo endereço. Se já confirmou no novo, pronto: o e-mail acima já é o novo.
          </FormAlert>
        ) : null}
        {sentTo ? (
          <FormAlert tone="success">
            Enviamos um link para <strong>{email}</strong> (seu e-mail atual). Confirme por lá e, em
            seguida, confirme também no novo endereço ({sentTo}).
          </FormAlert>
        ) : null}
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <form
          noValidate
          className="space-y-4"
          onSubmit={form.handleSubmit(async (values) => {
            setFormError(null)
            const result = await callAction(requestEmailChangeAction(values))
            if (!result.ok) {
              setFormError(result.error)
              return
            }
            setSentTo(values.newEmail)
            form.reset()
          })}
        >
          <Field data-invalid={!!errors.newEmail} className="max-w-md">
            <FieldLabel htmlFor="new-email">Novo e-mail</FieldLabel>
            <Input
              id="new-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              aria-invalid={!!errors.newEmail}
              {...form.register("newEmail")}
            />
            <FieldDescription>
              Por segurança, a troca precisa ser confirmada nos dois e-mails, o atual e o novo.
            </FieldDescription>
            <FieldError>{errors.newEmail?.message}</FieldError>
          </Field>
          <Button type="submit" variant="outline" disabled={isSubmitting}>
            {isSubmitting ? "Enviando..." : "Trocar e-mail"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
