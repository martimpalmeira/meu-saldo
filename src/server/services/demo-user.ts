import "server-only"

import { hashPassword } from "better-auth/crypto"
import { and, eq, isNull, lte, sql } from "drizzle-orm"
import { addDays, addMonths, dayInMonth, type IsoDate, monthBounds, monthOf } from "@/lib/dates"
import type { TransactionInput } from "@/lib/validators/transactions"
import { createAccount } from "@/server/data/accounts"
import { checkBudgetAlerts, copyPreviousBudgets, setBudget } from "@/server/data/budgets"
import { createCreditCard, payInvoice } from "@/server/data/credit-cards"
import { addContribution, createGoal } from "@/server/data/goals"
import { invoicePaidSql, invoiceTotalSql } from "@/server/data/invoice-core"
import { checkInvoiceDueAlerts } from "@/server/data/notifications"
import { completeOnboarding, updatePreferences } from "@/server/data/preferences"
import { createTransaction } from "@/server/data/transactions"
import { db } from "@/server/db"
import { account, cardInvoice as invoice, category, transaction, user } from "@/server/db/schema"
import { ensureUserDefaults } from "@/server/services/user-defaults"

/*
 * Demo user (spec 10): 12 months of realistic, deterministic data (fixed PRNG seed), created
 * through the real data layer so invoices, installments and recurrences behave like real use.
 * Used by `pnpm db:seed` and by the report tests.
 */

export const DEMO_EMAIL = "demo@meusaldo.app"
export const DEMO_NAME = "Ana Souza"
export const DEMO_INCOME_CENTS = 750000n

/** Small, fast, seedable PRNG (mulberry32): same seed, same data. */
export function createRandom(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    /** Amount in cents between min and max reais, rounded to 10 cents. */
    cents: (minReais: number, maxReais: number) =>
      BigInt(Math.round((minReais + next() * (maxReais - minReais)) * 10) * 10),
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!,
    chance: (p: number) => next() < p,
  }
}

type Random = ReturnType<typeof createRandom>

async function recreateUser(email: string, password: string) {
  await db.delete(user).where(eq(user.email, email))
  const [created] = await db
    .insert(user)
    .values({ name: DEMO_NAME, email, emailVerified: true })
    .returning({ id: user.id })
  const userId = created!.id
  await db.insert(account).values({
    userId,
    accountId: userId,
    providerId: "credential",
    password: await hashPassword(password),
  })
  await ensureUserDefaults(userId)
  await updatePreferences(userId, { monthlyIncomeCents: DEMO_INCOME_CENTS })
  await completeOnboarding(userId)
  return userId
}

async function categoryIds(userId: string) {
  const rows = await db
    .select({ id: category.id, name: category.name })
    .from(category)
    .where(eq(category.userId, userId))
  const map = new Map(rows.map((r) => [r.name, r.id]))
  return (name: string) => {
    const id = map.get(name)
    if (!id) throw new Error(`Categoria padrão ausente: ${name}`)
    return id
  }
}

/** Every invoice already due (up to today) is paid in full from the checking account. */
async function payDueInvoices(userId: string, checkingId: string, today: IsoDate) {
  const due = await db
    .select({
      cardId: invoice.creditCardId,
      referenceMonth: invoice.referenceMonth,
      dueDate: invoice.dueDate,
      total: invoiceTotalSql,
      paid: invoicePaidSql,
    })
    .from(invoice)
    .leftJoin(
      transaction,
      and(
        eq(transaction.userId, invoice.userId),
        eq(transaction.invoiceId, invoice.id),
        isNull(transaction.deletedAt),
      ),
    )
    .where(and(eq(invoice.userId, userId), lte(invoice.dueDate, today)))
    .groupBy(invoice.id)
    .orderBy(invoice.dueDate)
  for (const inv of due) {
    const left = BigInt(inv.total) - BigInt(inv.paid)
    if (left <= 0n) continue
    await payInvoice(userId, {
      cardId: inv.cardId,
      referenceMonth: inv.referenceMonth,
      accountId: checkingId,
      amountCents: left,
      date: inv.dueDate,
    })
  }
}

export async function seedDemoUser({
  today,
  email = DEMO_EMAIL,
  password,
  seed = 20261213,
}: {
  today: IsoDate
  email?: string
  password: string
  seed?: number
}) {
  const rnd: Random = createRandom(seed)
  const userId = await recreateUser(email, password)
  const cat = await categoryIds(userId)
  const firstMonth = addMonths(monthOf(today), -11)
  const start = monthBounds(firstMonth).start

  const checking = await createAccount(userId, {
    name: "Conta corrente",
    type: "checking",
    initialBalanceCents: 320000n,
    color: 2,
    icon: "landmark",
    includeInTotal: true,
  })
  const savings = await createAccount(userId, {
    name: "Poupança",
    type: "savings",
    initialBalanceCents: 850000n,
    color: 9,
    icon: "piggy",
    includeInTotal: true,
  })
  const wallet = await createAccount(userId, {
    name: "Carteira",
    type: "cash",
    initialBalanceCents: 15000n,
    color: 7,
    icon: "wallet",
    includeInTotal: true,
  })
  const purple = await createCreditCard(userId, {
    name: "Roxinho",
    limitCents: 900000n,
    closingDay: 3,
    dueDay: 10,
    defaultPaymentAccountId: checking.id,
    color: 2,
    icon: "creditCard",
  })
  const orange = await createCreditCard(userId, {
    name: "Laranjinha",
    limitCents: 500000n,
    closingDay: 25,
    dueDay: 5,
    defaultPaymentAccountId: checking.id,
    color: 6,
    icon: "creditCard",
  })

  let count = 0
  const addAny = async (input: TransactionInput) => {
    const created = await createTransaction(userId, input)
    count += created.length
  }
  const add = addAny
  const base = {
    notes: null,
    tags: [] as string[],
    status: "paid" as const,
    installments: 1,
    repeat: null,
  }
  const expense = (
    amountCents: bigint,
    categoryName: string,
    date: IsoDate,
    description: string,
    source: { accountId: string } | { creditCardId: string },
    extra: Partial<Extract<TransactionInput, { type: "expense" }>> = {},
  ): TransactionInput => ({
    ...base,
    type: "expense",
    amountCents,
    date,
    description,
    categoryId: cat(categoryName),
    accountId: "accountId" in source ? source.accountId : null,
    creditCardId: "creditCardId" in source ? source.creditCardId : null,
    ...extra,
  })
  const monthly = (endDate: IsoDate | null = null) => ({
    frequency: "monthly" as const,
    interval: 1,
    endDate,
    autoMarkAsPaid: true,
  })
  const onChecking = { accountId: checking.id }
  const onPurple = { creditCardId: purple.id }
  const onOrange = { creditCardId: orange.id }

  // Fixed income and bills: recurring rules starting 12 months ago (past ones are created now).
  await add({
    ...base,
    type: "income",
    amountCents: DEMO_INCOME_CENTS,
    date: dayInMonth(firstMonth, 5),
    description: "Salário",
    categoryId: cat("Salário"),
    accountId: checking.id,
    repeat: monthly(),
  })
  const fixed: [
    bigint,
    string,
    number,
    string,
    { accountId: string } | { creditCardId: string },
  ][] = [
    [180000n, "Aluguel/financiamento", 10, "Aluguel", onChecking],
    [42000n, "Condomínio", 10, "Condomínio", onChecking],
    [32000n, "Plano de saúde", 15, "Plano de saúde", onChecking],
    [11990n, "Internet e telefone", 12, "Internet fibra", onPurple],
    [5590n, "Streaming", 8, "Netflix", onPurple],
    [2190n, "Streaming", 18, "Spotify", onPurple],
    [9990n, "Academia", 6, "Academia", onOrange],
    [1990n, "Aplicativos", 22, "Armazenamento na nuvem", onOrange],
  ]
  for (const [amount, name, day, description, source] of fixed) {
    await add(
      expense(amount, name, dayInMonth(firstMonth, day), description, source, {
        repeat: monthly(),
      }),
    )
  }

  // Installment purchases on the cards.
  await add(
    expense(360000n, "Eletrônicos", addDays(start, 40), "Celular novo", onOrange, {
      installments: 12,
    }),
  )
  await add(
    expense(
      249900n,
      "Casa e decoração",
      dayInMonth(addMonths(monthOf(today), -3), 14),
      "Sofá",
      onPurple,
      {
        installments: 10,
      },
    ),
  )
  await add(
    expense(
      186000n,
      "Viagens",
      dayInMonth(addMonths(firstMonth, 6), 2),
      "Passagens de avião",
      onPurple,
      {
        installments: 6,
      },
    ),
  )

  // Everyday spending, month by month, with a little seasonality.
  for (let m = 0; m < 12; m++) {
    const month = addMonths(firstMonth, m)
    const { end } = monthBounds(month)
    const monthDays = Number(end.slice(8, 10))
    const day = (d: number) => dayInMonth(month, d)
    // In the current month only the days already past get spending.
    const add = async (input: TransactionInput) => (input.date <= today ? addAny(input) : undefined)
    const december = month.endsWith("-12")
    const trip = m === 6
    const shopIn = (n: number) => Array.from({ length: n }, () => rnd.int(1, monthDays))

    for (const d of shopIn(rnd.int(4, 5))) {
      await add(
        expense(
          rnd.cents(140, 420),
          "Mercado",
          day(d),
          rnd.pick(["Supermercado", "Atacadão", "Hortifruti"]),
          rnd.chance(0.6) ? onPurple : onChecking,
        ),
      )
    }
    for (const d of shopIn(rnd.int(2, 4) + (december ? 2 : 0))) {
      await add(
        expense(
          rnd.cents(60, 190),
          "Restaurantes",
          day(d),
          rnd.pick(["Restaurante", "Pizzaria", "Japonês"]),
          onPurple,
        ),
      )
    }
    // Delivery grows in the last months (feeds the "acima da média" insight).
    const deliveries = rnd.int(3, 5) + (m >= 10 ? 3 : 0)
    for (const d of shopIn(deliveries)) {
      await add(expense(rnd.cents(35, 85), "Delivery", day(d), "iFood", onOrange))
    }
    for (const d of shopIn(rnd.int(4, 8))) {
      await add(
        expense(
          rnd.cents(8, 32),
          "Padaria e lanches",
          day(d),
          "Padaria",
          rnd.chance(0.5) ? { accountId: wallet.id } : onChecking,
        ),
      )
    }
    for (const d of shopIn(2)) {
      await add(expense(rnd.cents(150, 260), "Combustível", day(d), "Posto", onOrange))
    }
    for (const d of shopIn(rnd.int(2, 5))) {
      await add(expense(rnd.cents(14, 48), "Uber e táxi", day(d), "Uber", onPurple))
    }
    await add(expense(rnd.cents(160, 290), "Energia", day(20), "Conta de luz", onChecking))
    await add(expense(rnd.cents(70, 120), "Água", day(21), "Conta de água", onChecking))
    if (rnd.chance(0.7)) {
      await add(
        expense(
          rnd.cents(25, 140),
          "Farmácia e remédios",
          day(rnd.int(1, 28)),
          "Farmácia",
          onPurple,
        ),
      )
    }
    for (const d of shopIn(rnd.int(1, 2) + (trip ? 3 : 0))) {
      await add(
        expense(
          rnd.cents(50, 180),
          trip ? "Viagens" : "Cinema e eventos",
          day(d),
          trip ? "Passeio" : "Cinema",
          onPurple,
        ),
      )
    }
    if (rnd.chance(0.5) || december) {
      await add(
        expense(rnd.cents(90, 380), "Roupas", day(rnd.int(1, 28)), "Loja de roupas", onOrange),
      )
    }
    if (december) {
      for (const d of shopIn(4)) {
        await add(
          expense(rnd.cents(60, 250), "Presentes e doações", day(d), "Presente de Natal", onPurple),
        )
      }
    }
    if (rnd.chance(0.4)) {
      await add(expense(rnd.cents(40, 120), "Pets", day(rnd.int(1, 28)), "Ração", onChecking))
    }
    if (rnd.chance(0.35)) {
      await add({
        ...base,
        type: "income",
        amountCents: rnd.cents(400, 1600),
        date: day(rnd.int(10, 25)),
        description: "Projeto freelance",
        categoryId: cat("Freelance/autônomo"),
        accountId: checking.id,
      })
    }
    // Monthly saving: transfer to the savings account (not income nor expense).
    if (day(7) <= today) {
      await add({
        ...base,
        type: "transfer",
        amountCents: 50000n,
        date: day(7),
        description: "Guardar na poupança",
        fromAccountId: checking.id,
        toAccountId: savings.id,
      })
      await add({
        ...base,
        type: "income",
        amountCents: rnd.cents(38, 52),
        date: day(1),
        description: "Rendimento da poupança",
        categoryId: cat("Rendimentos"),
        accountId: savings.id,
      })
    }
  }

  // Something still to pay this month.
  await add(
    expense(
      48000n,
      "Consultas e exames",
      addDays(today, 3) <= monthBounds(monthOf(today)).end ? addDays(today, 3) : today,
      "Dentista",
      onChecking,
      {
        status: "pending",
      },
    ),
  )

  await payDueInvoices(userId, checking.id, today)

  // Budgets for the last 3 months.
  const budgets: [string, bigint][] = [
    ["Moradia", 270000n],
    ["Alimentação", 190000n],
    ["Transporte", 70000n],
    ["Saúde", 50000n],
    ["Lazer", 40000n],
    ["Compras", 60000n],
    ["Assinaturas e serviços", 25000n],
  ]
  const current = monthOf(today)
  for (const [name, amount] of budgets) {
    await setBudget(userId, {
      categoryId: cat(name),
      month: addMonths(current, -2),
      amountCents: amount,
    })
  }
  await copyPreviousBudgets(userId, addMonths(current, -1))
  await copyPreviousBudgets(userId, current)

  // Goals.
  const reserve = await createGoal(userId, {
    name: "Reserva de emergência",
    targetCents: 2000000n,
    targetDate: null,
    icon: "vault",
    color: 9,
    linkedAccountId: savings.id,
  })
  for (let m = 0; m < 12; m++) {
    const date = dayInMonth(addMonths(firstMonth, m), 7)
    if (date > today) break
    await addContribution(userId, {
      goalId: reserve.id,
      kind: "deposit",
      amountCents: 50000n,
      date,
      note: null,
    })
  }
  const travel = await createGoal(userId, {
    name: "Viagem para o Nordeste",
    targetCents: 800000n,
    targetDate: dayInMonth(addMonths(current, 8), 15),
    icon: "plane",
    color: 11,
    linkedAccountId: savings.id,
  })
  for (const [back, cents] of [
    [5, 60000n],
    [3, 80000n],
    [1, 70000n],
  ] as const) {
    await addContribution(userId, {
      goalId: travel.id,
      kind: "deposit",
      amountCents: cents,
      date: dayInMonth(addMonths(current, -back), 10),
      note: null,
    })
  }
  const laptop = await createGoal(userId, {
    name: "Notebook novo",
    targetCents: 400000n,
    targetDate: null,
    icon: "laptop",
    color: 1,
    linkedAccountId: null,
  })
  await addContribution(userId, {
    goalId: laptop.id,
    kind: "deposit",
    amountCents: 400000n,
    date: dayInMonth(addMonths(current, -4), 20),
    note: "13º salário",
  })

  await checkBudgetAlerts(db, userId, today)
  await checkInvoiceDueAlerts(db, userId, today)

  const [{ total } = { total: 0 }] = await db
    .select({ total: sql<number>`COUNT(*)::int` })
    .from(transaction)
    .where(eq(transaction.userId, userId))
  return { userId, created: count, total }
}
