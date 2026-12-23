import "server-only"

import { and, asc, eq, isNull } from "drizzle-orm"
import { strToU8, zipSync } from "fflate"
import { brDate, brNumber, type CsvCell, toCsv } from "@/lib/export/csv"
import { ACCOUNT_TYPES, BUDGET_GROUPS } from "@/lib/catalog/labels"
import type { IsoDate } from "@/lib/dates"
import { getAccountBalances, listTransactionsForExport } from "@/server/data/transactions"
import { db } from "@/server/db"
import {
  account,
  auditLog,
  budget,
  cardInvoice,
  category,
  clientRequest,
  creditCard,
  financialAccount,
  goal,
  goalContribution,
  notification,
  recurringRule,
  session,
  transaction,
  user,
  userPreferences,
} from "@/server/db/schema"
import { transactionsToCsv } from "./transactions-csv"

/**
 * Everything the app keeps about ONE user (LGPD, spec 7.12), always filtered by `userId`.
 * Never included: password hashes, 2FA secrets and backup codes, session and OAuth tokens.
 */
export async function collectUserData(userId: string, today: IsoDate) {
  const [
    [profile],
    [preferences],
    signIn,
    sessions,
    accounts,
    cards,
    invoices,
    categories,
    rules,
    transactions,
    budgets,
    goals,
    contributions,
    notifications,
    security,
    submissions,
    balances,
  ] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        image: user.image,
        twoFactorEnabled: user.twoFactorEnabled,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      })
      .from(user)
      .where(eq(user.id, userId)),
    db.select().from(userPreferences).where(eq(userPreferences.userId, userId)),
    db
      .select({ provider: account.providerId, createdAt: account.createdAt })
      .from(account)
      .where(eq(account.userId, userId)),
    db
      .select({
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
      })
      .from(session)
      .where(eq(session.userId, userId)),
    db
      .select()
      .from(financialAccount)
      .where(eq(financialAccount.userId, userId))
      .orderBy(asc(financialAccount.sortOrder)),
    db
      .select()
      .from(creditCard)
      .where(eq(creditCard.userId, userId))
      .orderBy(asc(creditCard.sortOrder)),
    db
      .select()
      .from(cardInvoice)
      .where(eq(cardInvoice.userId, userId))
      .orderBy(asc(cardInvoice.dueDate)),
    db
      .select()
      .from(category)
      .where(eq(category.userId, userId))
      .orderBy(asc(category.kind), asc(category.sortOrder)),
    db
      .select()
      .from(recurringRule)
      .where(eq(recurringRule.userId, userId))
      .orderBy(asc(recurringRule.startDate)),
    db
      .select()
      .from(transaction)
      .where(and(eq(transaction.userId, userId), isNull(transaction.deletedAt)))
      .orderBy(asc(transaction.date), asc(transaction.id)),
    db.select().from(budget).where(eq(budget.userId, userId)).orderBy(asc(budget.month)),
    db.select().from(goal).where(eq(goal.userId, userId)).orderBy(asc(goal.createdAt)),
    db
      .select()
      .from(goalContribution)
      .where(eq(goalContribution.userId, userId))
      .orderBy(asc(goalContribution.date)),
    db
      .select()
      .from(notification)
      .where(eq(notification.userId, userId))
      .orderBy(asc(notification.createdAt)),
    db
      .select({
        event: auditLog.event,
        createdAt: auditLog.createdAt,
        ip: auditLog.ip,
        device: auditLog.device,
        location: auditLog.location,
        userAgent: auditLog.userAgent,
      })
      .from(auditLog)
      .where(eq(auditLog.userId, userId))
      .orderBy(asc(auditLog.createdAt)),
    db.select().from(clientRequest).where(eq(clientRequest.userId, userId)),
    getAccountBalances(userId, today),
  ])

  return {
    profile: profile ?? null,
    preferences: preferences ?? null,
    signInMethods: signIn,
    sessions,
    accounts: accounts.map((a) => ({
      ...a,
      currentBalanceCents: balances.get(a.id)?.current ?? 0n,
    })),
    creditCards: cards,
    invoices,
    categories,
    recurringRules: rules,
    transactions,
    budgets,
    goals,
    goalContributions: contributions,
    notifications,
    securityEvents: security,
    /** Technical ids that stop a transaction from being saved twice. */
    submissions,
  }
}

export type UserData = Awaited<ReturnType<typeof collectUserData>>

/** JSON with money as integer cents (exact) and dates as ISO strings. */
export function userDataJson(data: UserData, exportedAt: Date) {
  return JSON.stringify(
    {
      app: "Meu Saldo",
      exportedAt: exportedAt.toISOString(),
      notes:
        "Valores em centavos (ex.: 12345 = R$ 123,45). Datas sem hora no formato AAAA-MM-DD. Lançamentos de despesa e receita têm valor positivo; o tipo e a direção dizem se entrou ou saiu.",
      ...data,
    },
    (_key, value: unknown) => (typeof value === "bigint" ? Number(value) : value),
    2,
  )
}

const yesNo = (v: boolean) => (v ? "Sim" : "Não")
const money = (cents: bigint | null) => (cents === null ? null : brNumber(cents))
const day = (iso: string | null) => (iso ? brDate(iso) : null)
const FREQUENCY = { weekly: "Semanal", monthly: "Mensal", yearly: "Anual" } as const
const GOAL_STATUS = {
  active: "Em andamento",
  achieved: "Concluída",
  archived: "Arquivada",
} as const

/** Friendly CSVs, one per kind of data, in the same Brazilian format as the report CSV. */
export function userDataCsvs(data: UserData, allTransactionsCsv: string): Record<string, string> {
  const categoryName = new Map(data.categories.map((c) => [c.id, c.name]))
  const accountName = new Map(data.accounts.map((a) => [a.id, a.name]))
  const cardName = new Map(data.creditCards.map((c) => [c.id, c.name]))
  const goalName = new Map(data.goals.map((g) => [g.id, g.name]))
  const name = (map: Map<string, string>, id: string | null) => (id ? (map.get(id) ?? null) : null)

  const csv = (header: string[], rows: CsvCell[][]) => toCsv(header, rows)
  return {
    "transacoes.csv": allTransactionsCsv,
    "contas.csv": csv(
      [
        "Nome",
        "Tipo",
        "Saldo inicial (R$)",
        "Saldo atual (R$)",
        "Soma no saldo total",
        "Arquivada",
      ],
      data.accounts.map((a) => [
        a.name,
        ACCOUNT_TYPES[a.type].label,
        money(a.initialBalanceCents),
        money(a.currentBalanceCents),
        yesNo(a.includeInTotal),
        yesNo(!!a.archivedAt),
      ]),
    ),
    "cartoes.csv": csv(
      ["Nome", "Limite (R$)", "Dia de fechamento", "Dia de vencimento", "Arquivado"],
      data.creditCards.map((c) => [
        c.name,
        money(c.limitCents),
        { number: String(c.closingDay) },
        { number: String(c.dueDay) },
        yesNo(!!c.archivedAt),
      ]),
    ),
    "categorias.csv": csv(
      ["Nome", "Categoria principal", "Tipo", "Grupo do orçamento", "Arquivada"],
      data.categories.map((c) => [
        c.name,
        name(categoryName, c.parentId),
        c.kind === "expense" ? "Despesa" : "Receita",
        c.budgetGroup ? BUDGET_GROUPS[c.budgetGroup].label : null,
        yesNo(!!c.archivedAt),
      ]),
    ),
    "recorrencias.csv": csv(
      [
        "Descrição",
        "Tipo",
        "Valor (R$)",
        "Frequência",
        "A cada",
        "Início",
        "Fim",
        "Encerrada em",
        "Categoria",
        "Conta ou cartão",
        "Ativa",
      ],
      data.recurringRules.map((r) => [
        r.description,
        r.type === "expense" ? "Despesa" : r.type === "income" ? "Receita" : "Transferência",
        money(r.amountCents),
        FREQUENCY[r.frequency],
        { number: String(r.interval) },
        day(r.startDate),
        day(r.endDate),
        day(r.endedOn),
        name(categoryName, r.categoryId),
        name(accountName, r.accountId) ?? name(cardName, r.creditCardId),
        yesNo(r.active && !r.endedOn),
      ]),
    ),
    "orcamentos.csv": csv(
      ["Mês", "Categoria", "Limite (R$)"],
      data.budgets.map((b) => [b.month, name(categoryName, b.categoryId), money(b.amountCents)]),
    ),
    "metas.csv": csv(
      ["Nome", "Objetivo (R$)", "Data-alvo", "Situação", "Concluída em"],
      data.goals.map((g) => [
        g.name,
        money(g.targetCents),
        day(g.targetDate),
        GOAL_STATUS[g.status],
        g.achievedAt ? brDate(g.achievedAt.toISOString()) : null,
      ]),
    ),
    "metas-movimentos.csv": csv(
      ["Data", "Meta", "Valor (R$)", "Observação"],
      data.goalContributions.map((c) => [
        day(c.date),
        name(goalName, c.goalId),
        money(c.amountCents),
        c.note,
      ]),
    ),
  }
}

const README = `Meu Saldo: seus dados

Este arquivo tem tudo o que o Meu Saldo guarda sobre você.

- meus-dados.json: todos os dados, completos (valores em centavos).
- transacoes.csv, contas.csv, cartoes.csv, categorias.csv, recorrencias.csv, orcamentos.csv,
  metas.csv e metas-movimentos.csv: as mesmas informações em planilhas, prontas para abrir no
  Excel ou no Google Planilhas (separador ";" e valores no formato brasileiro).

Não estão aqui, por segurança: sua senha, os segredos da verificação em duas etapas e os
códigos de acesso das sessões.
`

/** The LGPD export: README + JSON + CSVs in one ZIP. */
export async function buildUserDataZip(userId: string, today: IsoDate, now = new Date()) {
  const data = await collectUserData(userId, today)
  const transactionsCsv = transactionsToCsv(await listTransactionsForExport(userId))
  const files: Record<string, Uint8Array> = {
    "LEIA-ME.txt": strToU8(README),
    "meus-dados.json": strToU8(userDataJson(data, now)),
  }
  for (const [fileName, content] of Object.entries(userDataCsvs(data, transactionsCsv))) {
    files[fileName] = strToU8(content)
  }
  return zipSync(files, { level: 6, mtime: now })
}
