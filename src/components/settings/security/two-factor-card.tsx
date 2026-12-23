"use client"

import { Info, ShieldCheck, ShieldOff } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { FormAlert } from "@/components/auth/form-alert"
import { PasswordInput } from "@/components/auth/password-input"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp"
import { callAction } from "@/lib/offline/call-action"
import {
  confirmTwoFactorAction,
  disableTwoFactorAction,
  regenerateBackupCodesAction,
  startTwoFactorSetupAction,
  type TwoFactorSetup,
} from "@/server/actions/security"
import { BackupCodes } from "./backup-codes"

type Flow = "enable" | "disable" | "codes" | null
type Step = "password" | "scan" | "codes"

function PasswordStep({
  description,
  submitLabel,
  destructive,
  onSubmit,
}: {
  description: string
  submitLabel: string
  destructive?: boolean
  onSubmit: (password: string) => Promise<string | null>
}) {
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!password) {
          setError("Informe sua senha.")
          return
        }
        setPending(true)
        setError(await onSubmit(password))
        setPending(false)
      }}
    >
      <p className="text-sm text-muted-foreground">{description}</p>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field>
        <FieldLabel htmlFor="confirm-password">Sua senha</FieldLabel>
        <PasswordInput
          id="confirm-password"
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <DialogFooter>
        <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
          {pending ? "Confirmando..." : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  )
}

function ScanStep({ setup, onConfirmed }: { setup: TwoFactorSetup; onConfirmed: () => void }) {
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function confirm(value: string) {
    if (!/^\d{6}$/.test(value)) {
      setError("O código tem 6 números.")
      return
    }
    setPending(true)
    const result = await callAction(confirmTwoFactorAction({ code: value }))
    setPending(false)
    if (!result.ok) {
      setError(result.error)
      setCode("")
      return
    }
    onConfirmed()
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        void confirm(code)
      }}
    >
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
        <li>
          Instale um app autenticador (Google Authenticator, Microsoft Authenticator ou Authy).
        </li>
        <li>No app, escolha adicionar conta e aponte a câmera para o código abaixo.</li>
        <li>Digite o código de 6 números que aparecer no app.</li>
      </ol>
      <div className="flex flex-col items-center gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- data URL generated on the server */}
        <img
          src={setup.qrCodeDataUrl}
          alt="QR code para configurar o aplicativo autenticador"
          width={200}
          height={200}
          className="rounded-lg border bg-white p-2"
        />
        <details className="w-full text-center text-sm">
          <summary className="cursor-pointer text-primary">Não consigo ler o QR code</summary>
          <p className="mt-2 text-muted-foreground">Digite esta chave no app:</p>
          <code className="mt-1 block rounded bg-muted px-2 py-1 font-mono text-sm break-all select-all">
            {setup.secret}
          </code>
        </details>
      </div>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field>
        <FieldLabel htmlFor="setup-code">Código do aplicativo</FieldLabel>
        <InputOTP
          id="setup-code"
          maxLength={6}
          value={code}
          onChange={(v) => {
            setCode(v)
            if (v.length === 6 && !pending) void confirm(v)
          }}
          inputMode="numeric"
          pattern="^[0-9]*$"
          autoComplete="one-time-code"
          aria-label="Código de 6 números"
          containerClassName="justify-center"
        >
          <InputOTPGroup>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <InputOTPSlot key={i} index={i} className="size-11 text-lg" />
            ))}
          </InputOTPGroup>
        </InputOTP>
      </Field>
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Verificando..." : "Ativar"}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function TwoFactorCard({
  enabled,
  hasPassword,
}: {
  enabled: boolean
  hasPassword: boolean
}) {
  const router = useRouter()
  const [flow, setFlow] = useState<Flow>(null)
  const [step, setStep] = useState<Step>("password")
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null)
  const [codes, setCodes] = useState<string[]>([])

  function open(next: Flow) {
    setFlow(next)
    setStep("password")
    setSetup(null)
    setCodes([])
  }

  function close() {
    setFlow(null)
    router.refresh()
  }

  const title =
    flow === "enable"
      ? "Ativar verificação em duas etapas"
      : flow === "disable"
        ? "Desativar verificação em duas etapas"
        : "Gerar novos códigos de backup"

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          {enabled ? (
            <ShieldCheck aria-hidden className="size-4 text-positive" />
          ) : (
            <ShieldOff aria-hidden className="size-4 text-muted-foreground" />
          )}
          Verificação em duas etapas
          <Badge
            variant="secondary"
            className={enabled ? "bg-positive/12 text-positive" : "text-muted-foreground"}
          >
            {enabled ? "Ativa" : "Desativada"}
          </Badge>
        </CardTitle>
        <CardDescription>
          Além da senha, pedimos um código do aplicativo autenticador do seu celular ao entrar.
          Mesmo que alguém descubra sua senha, não consegue acessar sua conta.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2.5 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>
            A verificação em duas etapas protege a entrada com <strong>e-mail e senha</strong>.
            Quando você entra com o Google, quem protege o acesso é a sua conta Google: ative a
            verificação em duas etapas também lá.
          </p>
        </div>
        {!hasPassword ? (
          <p className="text-sm text-muted-foreground">
            Para ativar, primeiro crie uma senha no quadro acima.
          </p>
        ) : enabled ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => open("codes")}>
              Gerar novos códigos de backup
            </Button>
            <Button variant="destructive" onClick={() => open("disable")}>
              Desativar
            </Button>
          </div>
        ) : (
          <Button onClick={() => open("enable")}>Ativar verificação em duas etapas</Button>
        )}
      </CardContent>

      <Dialog open={flow !== null} onOpenChange={(o) => (o ? null : close())}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {step === "codes"
                ? "Guarde estes códigos. Se perder o celular, cada um permite entrar uma vez."
                : flow === "enable" && step === "scan"
                  ? "Conecte o aplicativo autenticador à sua conta."
                  : "Por segurança, confirme que é você."}
            </DialogDescription>
          </DialogHeader>

          {flow === "enable" && step === "password" ? (
            <PasswordStep
              description="Digite sua senha para começar."
              submitLabel="Continuar"
              onSubmit={async (password) => {
                const result = await callAction(startTwoFactorSetupAction({ password }))
                if (!result.ok) return result.error
                setSetup(result.data)
                setCodes(result.data.backupCodes)
                setStep("scan")
                return null
              }}
            />
          ) : null}

          {flow === "enable" && step === "scan" && setup ? (
            <ScanStep
              setup={setup}
              onConfirmed={() => {
                toast.success("Verificação em duas etapas ativada!")
                setStep("codes")
              }}
            />
          ) : null}

          {flow === "disable" && step === "password" ? (
            <PasswordStep
              description="Sem a verificação em duas etapas, só a senha protege sua conta. Avisaremos por e-mail."
              submitLabel="Desativar"
              destructive
              onSubmit={async (password) => {
                const result = await callAction(disableTwoFactorAction({ password }))
                if (!result.ok) return result.error
                toast.success("Verificação em duas etapas desativada.")
                close()
                return null
              }}
            />
          ) : null}

          {flow === "codes" && step === "password" ? (
            <PasswordStep
              description="Os códigos antigos vão parar de funcionar."
              submitLabel="Gerar códigos"
              onSubmit={async (password) => {
                const result = await callAction(regenerateBackupCodesAction({ password }))
                if (!result.ok) return result.error
                setCodes(result.data.backupCodes)
                setStep("codes")
                return null
              }}
            />
          ) : null}

          {step === "codes" ? (
            <div className="space-y-4">
              <BackupCodes codes={codes} />
              <FieldDescription>
                Cada código funciona uma única vez. Guarde fora do celular: impresso ou num
                gerenciador de senhas.
              </FieldDescription>
              <DialogFooter>
                <Button onClick={close}>Já guardei os códigos</Button>
              </DialogFooter>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
