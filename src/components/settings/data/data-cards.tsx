"use client"

import { Download, TriangleAlert, Trash2 } from "lucide-react"
import { useState } from "react"
import { FormAlert } from "@/components/auth/form-alert"
import { GoogleButton } from "@/components/auth/google-button"
import { PasswordInput } from "@/components/auth/password-input"
import { DownloadButton } from "@/components/shared/download-button"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { callAction } from "@/lib/offline/call-action"
import { deleteAccountAction } from "@/server/actions/account"

export function ExportDataCard({ fallbackName }: { fallbackName: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Exportar meus dados</CardTitle>
        <CardDescription>
          Um arquivo ZIP com tudo o que o Meu Saldo guarda sobre você: lançamentos, contas, cartões,
          categorias, recorrências, orçamentos, metas e histórico de segurança. Vem em JSON
          (completo) e em planilhas CSV que abrem no Excel.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DownloadButton
          href="/api/meus-dados"
          fallbackName={fallbackName}
          icon={<Download aria-hidden />}
          pendingLabel="Preparando o arquivo…"
        >
          Baixar meus dados
        </DownloadButton>
      </CardContent>
    </Card>
  )
}

function DeleteAccountForm({
  hasPassword,
  twoFactorEnabled,
}: {
  hasPassword: boolean
  twoFactorEnabled: boolean
}) {
  const [confirmation, setConfirmation] = useState("")
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const confirmed = confirmation.trim().toUpperCase() === "EXCLUIR"

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        setPending(true)
        setError(null)
        // On success the action redirects to /conta-excluida.
        const result = await callAction(
          deleteAccountAction({
            confirmation,
            password: hasPassword ? password : undefined,
            code: twoFactorEnabled ? code : undefined,
          }),
        )
        if (!result.ok) {
          setError(result.error)
          setPending(false)
        }
      }}
    >
      <div className="flex gap-3 rounded-lg border border-negative/30 bg-negative/5 p-3 text-sm">
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-negative" />
        <p>
          Isso apaga sua conta e <strong>todos os seus dados</strong>, para sempre. Não dá para
          desfazer. Se quiser guardar uma cópia, baixe seus dados antes.
        </p>
      </div>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field>
        <FieldLabel htmlFor="delete-confirmation">Digite EXCLUIR para confirmar</FieldLabel>
        <Input
          id="delete-confirmation"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
        />
      </Field>
      {hasPassword ? (
        <Field>
          <FieldLabel htmlFor="delete-password">Sua senha</FieldLabel>
          <PasswordInput
            id="delete-password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
      ) : (
        <div className="space-y-2">
          <FieldDescription>
            Sua conta entra com o Google. Por segurança, se você entrou há mais de 15 minutos, entre
            de novo antes de excluir.
          </FieldDescription>
          <GoogleButton next="/configuracoes/dados" label="Entrar de novo com o Google" />
        </div>
      )}
      {twoFactorEnabled ? (
        <Field>
          <FieldLabel htmlFor="delete-code">Código de verificação</FieldLabel>
          <Input
            id="delete-code"
            inputMode="text"
            autoComplete="one-time-code"
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <FieldDescription>
            Os 6 números do app autenticador ou um dos seus códigos de backup.
          </FieldDescription>
        </Field>
      ) : null}
      <Button
        type="submit"
        variant="destructive"
        className="w-full"
        disabled={!confirmed || pending}
      >
        <Trash2 aria-hidden />
        {pending ? "Excluindo…" : "Excluir minha conta para sempre"}
      </Button>
    </form>
  )
}

export function DeleteAccountCard({
  hasPassword,
  twoFactorEnabled,
}: {
  hasPassword: boolean
  twoFactorEnabled: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <Card className="border-negative/30">
      <CardHeader>
        <CardTitle>Excluir minha conta</CardTitle>
        <CardDescription>
          Apaga a conta e todos os dados financeiros na hora. Guardamos apenas o registro de que a
          conta foi excluída, sem nenhum dado seu.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          <Trash2 aria-hidden />
          Excluir minha conta
        </Button>
      </CardContent>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title="Excluir sua conta?"
        description="Confirme que é você para continuar."
      >
        <DeleteAccountForm hasPassword={hasPassword} twoFactorEnabled={twoFactorEnabled} />
      </ResponsiveDialog>
    </Card>
  )
}
