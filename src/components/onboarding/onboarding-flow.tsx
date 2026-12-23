"use client"

import {
  ArrowLeft,
  Check,
  CreditCard,
  Landmark,
  PartyPopper,
  Smartphone,
  Tags,
  Wallet,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { toast } from "sonner"
import { AccountForm } from "@/components/accounts/account-form"
import { FormAlert } from "@/components/auth/form-alert"
import { CardForm } from "@/components/cards/card-form"
import { MoneyInput } from "@/components/forms/money-input"
import { IconChip } from "@/components/shared/icon-chip"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { fiftyThirtyTwenty, formatCents } from "@/lib/money"
import { profileSchema } from "@/lib/validators/finance"
import { callAction } from "@/lib/offline/call-action"
import {
  finishOnboardingAction,
  saveAccountStepAction,
  saveCardStepAction,
  saveCategoriesStepAction,
  saveIncomeStepAction,
  saveNameStepAction,
  skipStepAction,
} from "@/server/actions/onboarding"
import { InstallInstructions } from "@/components/pwa/install-instructions"

export type OnboardingCategory = {
  id: string
  name: string
  icon: string
  color: number
  kind: "expense" | "income"
  childNames: string[]
}

const STEPS = [
  { title: "Boas-vindas", icon: PartyPopper },
  { title: "Sua primeira conta", icon: Landmark },
  { title: "Cartão de crédito", icon: CreditCard },
  { title: "Categorias", icon: Tags },
  { title: "Renda do mês", icon: Wallet },
  { title: "Instale o app", icon: Smartphone },
] as const

function StepHeader({
  step,
  title,
  description,
}: {
  step: number
  title: string
  description: string
}) {
  return (
    <div className="mb-6 space-y-2">
      <p className="text-sm font-medium text-primary">
        Passo {step + 1} de {STEPS.length}
      </p>
      <h1 className="text-2xl md:text-3xl">{title}</h1>
      <p className="text-muted-foreground">{description}</p>
    </div>
  )
}

export function OnboardingFlow({
  initialStep,
  name: initialName,
  accounts: initialAccounts,
  categories,
  monthlyIncomeCents,
}: {
  initialStep: number
  name: string
  accounts: { id: string; name: string }[]
  categories: OnboardingCategory[]
  monthlyIncomeCents: bigint | null
}) {
  const router = useRouter()
  const [step, setStep] = useState(Math.min(initialStep, STEPS.length - 1))
  const [accounts, setAccounts] = useState(initialAccounts)
  const [finishing, startFinishing] = useTransition()

  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1))
  const skip = async (to: number) => {
    const result = await callAction(skipStepAction({ step: to }))
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    setStep(to)
  }
  const finish = () =>
    startFinishing(async () => {
      const result = await callAction(finishOnboardingAction())
      // On success the action redirects; we only get here on failure.
      if (result && !result.ok) toast.error(result.error)
      router.refresh()
    })

  const skipButton = (to: number, label = "Pular este passo") => (
    <Button type="button" variant="ghost" onClick={() => skip(to)}>
      {label}
    </Button>
  )

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="mb-8 flex items-center gap-3">
        {step > 0 ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setStep(step - 1)}
            aria-label="Voltar ao passo anterior"
          >
            <ArrowLeft aria-hidden />
          </Button>
        ) : null}
        <Progress
          value={((step + 1) / STEPS.length) * 100}
          className="h-2 flex-1"
          aria-label={`Progresso: passo ${step + 1} de ${STEPS.length}`}
        />
        <Button variant="link" className="shrink-0 px-0" disabled={finishing} onClick={finish}>
          Pular configuração
        </Button>
      </div>

      {step === 0 ? <NameStep initialName={initialName} onDone={next} /> : null}

      {step === 1 ? (
        <div>
          <StepHeader
            step={1}
            title="Onde está seu dinheiro?"
            description="Cadastre a conta que você mais usa, como a do banco ou a carteira. Dá para adicionar outras depois."
          />
          {accounts.length > 0 ? (
            <ul className="mb-5 space-y-2" aria-label="Contas já cadastradas">
              {accounts.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2 text-sm"
                >
                  <Check aria-hidden className="size-4 text-positive" />
                  {a.name}
                </li>
              ))}
            </ul>
          ) : null}
          <AccountForm
            key={accounts.length}
            submitLabel={accounts.length > 0 ? "Adicionar e continuar" : "Salvar e continuar"}
            onSubmit={async (values) => {
              const result = await callAction(saveAccountStepAction(values))
              if (result.ok) setAccounts((list) => [...list, result.data])
              return result
            }}
            onDone={next}
            secondaryAction={
              accounts.length > 0 ? (
                <Button type="button" variant="outline" onClick={() => skip(2)}>
                  Continuar sem adicionar
                </Button>
              ) : (
                skipButton(2)
              )
            }
          />
        </div>
      ) : null}

      {step === 2 ? (
        <div>
          <StepHeader
            step={2}
            title="Tem cartão de crédito?"
            description="Assim a gente organiza suas faturas e parcelas. Se não usa cartão, é só pular."
          />
          <CardForm
            accounts={accounts}
            submitLabel="Salvar e continuar"
            onSubmit={saveCardStepAction}
            onDone={next}
            secondaryAction={skipButton(3, "Não uso cartão")}
          />
        </div>
      ) : null}

      {step === 3 ? <CategoriesStep categories={categories} onDone={next} /> : null}

      {step === 4 ? (
        <IncomeStep initial={monthlyIncomeCents} onDone={next} onSkip={() => skip(5)} />
      ) : null}

      {step === 5 ? (
        <div>
          <StepHeader
            step={5}
            title="Leve o Meu Saldo no bolso"
            description="Instale o app no celular para anotar um gasto na hora, em poucos toques."
          />
          <InstallInstructions />
          <Button size="lg" className="mt-8 w-full" disabled={finishing} onClick={finish}>
            {finishing ? "Preparando..." : "Concluir e ir para o início"}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

function NameStep({ initialName, onDone }: { initialName: string; onDone: () => void }) {
  const [name, setName] = useState(initialName)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault()
        const parsed = profileSchema.safeParse({ name })
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? "Confira o nome.")
          return
        }
        setPending(true)
        const result = await callAction(saveNameStepAction(parsed.data))
        setPending(false)
        if (!result.ok) {
          setError(result.error)
          return
        }
        onDone()
      }}
    >
      <StepHeader
        step={0}
        title="Que bom ter você aqui!"
        description="Em poucos passos, o Meu Saldo fica com a sua cara. Leva uns 2 minutos e dá para pular qualquer etapa."
      />
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="display-name">Como você quer ser chamado?</FieldLabel>
        <Input
          id="display-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="given-name"
          aria-invalid={!!error}
          autoFocus
        />
        <FieldDescription>É assim que vamos te cumprimentar no início.</FieldDescription>
        <FieldError>{error}</FieldError>
      </Field>
      <Button type="submit" size="lg" className="mt-6 w-full" disabled={pending}>
        {pending ? "Salvando..." : "Vamos começar"}
      </Button>
    </form>
  )
}

function CategoriesStep({
  categories,
  onDone,
}: {
  categories: OnboardingCategory[]
  onDone: () => void
}) {
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set())
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggle = (id: string, keep: boolean) =>
    setUnchecked((prev) => {
      const nextSet = new Set(prev)
      if (keep) nextSet.delete(id)
      else nextSet.add(id)
      return nextSet
    })

  const group = (kind: "expense" | "income", label: string) => (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 font-semibold">{label}</legend>
      {categories
        .filter((c) => c.kind === kind)
        .map((c) => {
          const id = `cat-${c.id}`
          return (
            <label
              key={c.id}
              htmlFor={id}
              className="flex cursor-pointer items-center gap-3 rounded-lg border bg-card px-3 py-2.5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <Checkbox
                id={id}
                checked={!unchecked.has(c.id)}
                onCheckedChange={(v) => toggle(c.id, v === true)}
              />
              <IconChip icon={c.icon} color={c.color} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{c.name}</span>
                {c.childNames.length > 0 ? (
                  <span className="block truncate text-sm text-muted-foreground">
                    {c.childNames.join(", ")}
                  </span>
                ) : null}
              </span>
            </label>
          )
        })}
    </fieldset>
  )

  return (
    <div>
      <StepHeader
        step={3}
        title="Estas categorias servem pra você?"
        description="Já deixamos categorias prontas. Desmarque as que você não usa: elas ficam arquivadas e podem voltar quando quiser."
      />
      {error ? <FormAlert className="mb-4">{error}</FormAlert> : null}
      <div className="space-y-6">
        {group("expense", "Despesas")}
        {group("income", "Receitas")}
      </div>
      <Button
        size="lg"
        className="mt-6 w-full"
        disabled={pending}
        onClick={async () => {
          setPending(true)
          const result = await callAction(saveCategoriesStepAction({ archiveIds: [...unchecked] }))
          setPending(false)
          if (!result.ok) {
            setError(result.error)
            return
          }
          onDone()
        }}
      >
        {pending ? "Salvando..." : "Continuar"}
      </Button>
    </div>
  )
}

function IncomeStep({
  initial,
  onDone,
  onSkip,
}: {
  initial: bigint | null
  onDone: () => void
  onSkip: () => void
}) {
  const [income, setIncome] = useState<bigint>(initial ?? 0n)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const split = fiftyThirtyTwenty(income)
  const parts = [
    {
      label: "Essenciais",
      pct: "50%",
      cents: split.essentials,
      hint: "Moradia, mercado, contas, saúde",
      color: "bg-cat-1",
    },
    {
      label: "Estilo de vida",
      pct: "30%",
      cents: split.lifestyle,
      hint: "Lazer, restaurantes, compras",
      color: "bg-cat-3",
    },
    {
      label: "Poupar e investir",
      pct: "20%",
      cents: split.savings,
      hint: "Reserva e objetivos",
      color: "bg-cat-9",
    },
  ]

  return (
    <div>
      <StepHeader
        step={4}
        title="Quanto você recebe por mês?"
        description="É opcional e fica só com você. Com esse valor, sugerimos como dividir seu dinheiro."
      />
      {error ? <FormAlert className="mb-4">{error}</FormAlert> : null}
      <Field>
        <FieldLabel htmlFor="income">Renda mensal aproximada</FieldLabel>
        <MoneyInput id="income" value={income} onValueChange={setIncome} />
        <FieldDescription>Some salário e outras entradas que se repetem todo mês.</FieldDescription>
      </Field>

      {income > 0n ? (
        <section aria-label="Sugestão pela regra 50/30/20" className="mt-6 space-y-3">
          <p className="text-sm text-muted-foreground">
            Uma sugestão simples, a regra <strong className="text-foreground">50/30/20</strong>:
          </p>
          <ul className="space-y-2">
            {parts.map((p) => (
              <li
                key={p.label}
                className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5"
              >
                <span aria-hidden className={`size-3 shrink-0 rounded-full ${p.color}`} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {p.label} <span className="text-muted-foreground">({p.pct})</span>
                  </span>
                  <span className="block text-sm text-muted-foreground">{p.hint}</span>
                </span>
                <span className="money font-semibold">{formatCents(p.cents)}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Quando os orçamentos chegarem ao app, você poderá usar esta divisão como ponto de
            partida.
          </p>
        </section>
      ) : null}

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" onClick={onSkip}>
          Prefiro não informar
        </Button>
        <Button
          disabled={pending || income === 0n}
          onClick={async () => {
            setPending(true)
            const result = await callAction(saveIncomeStepAction({ monthlyIncomeCents: income }))
            setPending(false)
            if (!result.ok) {
              setError(result.error)
              return
            }
            onDone()
          }}
        >
          {pending ? "Salvando..." : "Salvar e continuar"}
        </Button>
      </div>
    </div>
  )
}
