import "server-only"

import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"
import { v7 as uuidv7 } from "uuid"
import type { z } from "zod"
import { addMonths, type IsoDate, type IsoMonth } from "@/lib/dates"
import {
  type InvoicePeriod,
  invoiceForMonth,
  invoiceForPurchase,
  invoiceLabel,
  invoiceStatus,
  type InvoiceStatus,
} from "@/lib/invoice"
import { formatCents } from "@/lib/money"
import type { creditCardSchema, payInvoiceSchema } from "@/lib/validators/finance"
import { db } from "@/server/db"
import {
  cardInvoice,
  creditCard,
  financialAccount,
  transaction,
  userPreferences,
} from "@/server/db/schema"
import { NotFoundError, UserFacingError } from "@/server/errors"
import { rulesUsing } from "./recurrences"
import {
  ensureInvoice,
  invoicePaidSql,
  invoiceTotalSql,
  refreshInvoices,
  requireCard,
} from "./invoice-core"
import { listInvoiceTransactions } from "./transactions"

/*
 * Credit cards and their invoices (spec 6.3 / 7.5). Every query is scoped by userId.
 */

export type CreditCardValues = z.output<typeof creditCardSchema>
export type PayInvoiceValues = z.output<typeof payInvoiceSchema>
export type CreditCardRow = typeof creditCard.$inferSelect

export async function listCreditCards(userId: string, { includeArchived = false } = {}) {
  return db
    .select()
    .from(creditCard)
    .where(
      and(
        eq(creditCard.userId, userId),
        includeArchived ? undefined : isNull(creditCard.archivedAt),
      ),
    )
    .orderBy(asc(creditCard.sortOrder), asc(creditCard.createdAt))
}

export async function getCreditCard(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(creditCard)
    .where(and(eq(creditCard.userId, userId), eq(creditCard.id, id)))
  return row ?? null
}

/** The default payment account must be the user's own and active (or unchanged). */
async function checkPaymentAccount(
  userId: string,
  accountId: string | null,
  current?: string | null,
) {
  if (!accountId || accountId === current) return
  const [account] = await db
    .select({ archivedAt: financialAccount.archivedAt })
    .from(financialAccount)
    .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, accountId)))
  if (!account || account.archivedAt) {
    throw new NotFoundError("Escolha uma conta válida para pagar a fatura.")
  }
}

/** Creates a card. The default payment account must belong to the same user. */
export async function createCreditCard(userId: string, values: CreditCardValues) {
  await checkPaymentAccount(userId, values.defaultPaymentAccountId)
  const [row] = await db
    .insert(creditCard)
    .values({
      ...values,
      userId,
      sortOrder: sql`(SELECT COALESCE(MAX(${creditCard.sortOrder}) + 1, 0) FROM ${creditCard} WHERE ${creditCard.userId} = ${userId})`,
    })
    .returning()
  return row!
}

/**
 * Updates a card. New closing/due days apply to invoices created from now on; existing
 * invoices keep their dates (they may already be closed or paid).
 */
export async function updateCreditCard(userId: string, id: string, values: CreditCardValues) {
  const current = await getCreditCard(userId, id)
  if (!current) throw new NotFoundError("Não encontramos esse cartão.")
  await checkPaymentAccount(userId, values.defaultPaymentAccountId, current.defaultPaymentAccountId)
  const [row] = await db
    .update(creditCard)
    .set(values)
    .where(and(eq(creditCard.userId, userId), eq(creditCard.id, id)))
    .returning()
  return row!
}

export async function setCreditCardArchived(userId: string, id: string, archived: boolean) {
  const rows = await db
    .update(creditCard)
    .set({ archivedAt: archived ? new Date() : null })
    .where(and(eq(creditCard.userId, userId), eq(creditCard.id, id)))
    .returning({ id: creditCard.id })
  if (rows.length === 0) throw new NotFoundError("Não encontramos esse cartão.")
}

/** Deletes a card without live transactions (purchases or payments); otherwise, archive it. */
export async function deleteCreditCard(userId: string, id: string) {
  await db.transaction(async (tx) => {
    const [card] = await tx
      .select({ id: creditCard.id })
      .from(creditCard)
      .where(and(eq(creditCard.userId, userId), eq(creditCard.id, id)))
    if (!card) throw new NotFoundError("Não encontramos esse cartão.")
    const [used] = await tx
      .select({ id: transaction.id })
      .from(transaction)
      .where(
        and(
          eq(transaction.userId, userId),
          eq(transaction.creditCardId, id),
          isNull(transaction.deletedAt),
        ),
      )
      .limit(1)
    if (used) {
      throw new UserFacingError(
        "Esse cartão tem lançamentos. Para tirá-lo da lista sem perder o histórico, use Arquivar.",
      )
    }
    if (await rulesUsing(tx, userId, { creditCardId: id })) {
      throw new UserFacingError(
        "Esse cartão é usado numa recorrência. Troque ou exclua a recorrência na tela Recorrentes antes.",
      )
    }
    // Deleted rows still in the undo window go for good (with the account leg of payments).
    const groups = tx
      .select({ id: transaction.transferGroupId })
      .from(transaction)
      .where(
        and(
          eq(transaction.userId, userId),
          eq(transaction.creditCardId, id),
          isNotNull(transaction.transferGroupId),
        ),
      )
    await tx
      .delete(transaction)
      .where(
        and(
          eq(transaction.userId, userId),
          isNotNull(transaction.deletedAt),
          or(eq(transaction.creditCardId, id), inArray(transaction.transferGroupId, groups)),
        ),
      )
    await tx.delete(creditCard).where(and(eq(creditCard.userId, userId), eq(creditCard.id, id)))
  })
}

/* ------------------------------------------------------------------ invoices */

type InvoiceTotals = {
  id: string
  creditCardId: string
  referenceMonth: IsoMonth
  closingDate: IsoDate
  dueDate: IsoDate
  totalCents: bigint
  paidCents: bigint
}

/** Stored invoices of the user's cards with their totals. */
async function invoiceTotals(userId: string, cardIds: string[]): Promise<InvoiceTotals[]> {
  if (cardIds.length === 0) return []
  const rows = await db
    .select({
      id: cardInvoice.id,
      creditCardId: cardInvoice.creditCardId,
      referenceMonth: cardInvoice.referenceMonth,
      closingDate: cardInvoice.closingDate,
      dueDate: cardInvoice.dueDate,
      total: invoiceTotalSql,
      paid: invoicePaidSql,
    })
    .from(cardInvoice)
    .leftJoin(
      transaction,
      and(
        eq(transaction.userId, cardInvoice.userId),
        eq(transaction.invoiceId, cardInvoice.id),
        isNull(transaction.deletedAt),
      ),
    )
    .where(and(eq(cardInvoice.userId, userId), inArray(cardInvoice.creditCardId, cardIds)))
    .groupBy(cardInvoice.id)
    .orderBy(asc(cardInvoice.referenceMonth))
  return rows.map(({ total, paid, ...r }) => ({
    ...r,
    totalCents: BigInt(total),
    paidCents: BigInt(paid),
  }))
}

const remainingOf = (i: { totalCents: bigint; paidCents: bigint }) =>
  i.totalCents > i.paidCents ? i.totalCents - i.paidCents : 0n

export type InvoiceSummary = InvoicePeriod & {
  totalCents: bigint
  paidCents: bigint
  remainingCents: bigint
  status: InvoiceStatus
}

function summarize(
  period: InvoicePeriod,
  stored: InvoiceTotals | undefined,
  today: IsoDate,
): InvoiceSummary {
  const base = stored ?? { ...period, totalCents: 0n, paidCents: 0n }
  return {
    referenceMonth: base.referenceMonth,
    closingDate: base.closingDate,
    dueDate: base.dueDate,
    totalCents: base.totalCents,
    paidCents: base.paidCents,
    remainingCents: remainingOf(base),
    status: invoiceStatus(base, today),
  }
}

export type CardOverview = {
  card: CreditCardRow
  /** The invoice that receives purchases made today. */
  current: InvoiceSummary
  /** Oldest closed invoice not fully paid (the bill to pay now), if any. */
  toPay: InvoiceSummary | null
  usedCents: bigint
  availableCents: bigint
}

/**
 * Cards with the current invoice and the limit (spec 6.3): available = limit − what is still
 * unpaid in all invoices (open, closed and future installments).
 */
export async function getCardOverviews(
  userId: string,
  today: IsoDate,
  { includeArchived = true } = {},
): Promise<CardOverview[]> {
  const cards = await listCreditCards(userId, { includeArchived })
  const invoices = await invoiceTotals(
    userId,
    cards.map((c) => c.id),
  )
  return cards.map((card) => {
    const own = invoices.filter((i) => i.creditCardId === card.id)
    const period = invoiceForPurchase(card, today)
    const current = summarize(
      period,
      own.find((i) => i.referenceMonth === period.referenceMonth),
      today,
    )
    const unpaidClosed = own.find(
      (i) => i.referenceMonth < period.referenceMonth && remainingOf(i) > 0n,
    )
    const usedCents = own.reduce((sum, i) => sum + remainingOf(i), 0n)
    return {
      card,
      current,
      toPay: unpaidClosed ? summarize(unpaidClosed, unpaidClosed, today) : null,
      usedCents,
      availableCents: card.limitCents - usedCents,
    }
  })
}

/** One invoice of a card (stored or still empty) with its purchases and payments. */
export async function getInvoiceView(
  userId: string,
  cardId: string,
  referenceMonth: IsoMonth | null,
  today: IsoDate,
) {
  const card = await getCreditCard(userId, cardId)
  if (!card) return null
  const invoices = await invoiceTotals(userId, [card.id])
  const currentMonth = invoiceForPurchase(card, today).referenceMonth
  const month = referenceMonth ?? currentMonth
  const stored = invoices.find((i) => i.referenceMonth === month)
  const invoice = summarize(invoiceForMonth(card, month), stored, today)
  const items = stored ? await listInvoiceTransactions(userId, stored.id) : []
  const months = invoices.map((i) => i.referenceMonth)
  const firstMonth = [currentMonth, ...months].sort()[0]!
  const lastMonth = [addMonths(currentMonth, 1), ...months].sort().at(-1)!
  const usedCents = invoices.reduce((sum, i) => sum + remainingOf(i), 0n)
  return {
    card,
    invoice,
    items,
    currentMonth,
    prevMonth: month > firstMonth ? addMonths(month, -1) : null,
    nextMonth: month < lastMonth ? addMonths(month, 1) : null,
    usedCents,
    availableCents: card.limitCents - usedCents,
  }
}

/**
 * Pays an invoice, in full or in part (several payments are allowed): a transfer from the
 * chosen account to the card (spec 6.3). The invoice becomes paid when the payments cover it.
 */
export async function payInvoice(userId: string, values: PayInvoiceValues) {
  return db.transaction(async (tx) => {
    const card = await requireCard(tx, userId, values.cardId, true)
    const [account] = await tx
      .select({ archivedAt: financialAccount.archivedAt })
      .from(financialAccount)
      .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, values.accountId)))
    if (!account) throw new NotFoundError("Não encontramos essa conta.")
    if (account.archivedAt) {
      throw new UserFacingError("Essa conta está arquivada. Restaure-a para usar de novo.")
    }
    const [stored] = await tx
      .select({ id: cardInvoice.id })
      .from(cardInvoice)
      .where(
        and(
          eq(cardInvoice.userId, userId),
          eq(cardInvoice.creditCardId, card.id),
          eq(cardInvoice.referenceMonth, values.referenceMonth),
        ),
      )
    if (!stored) throw new UserFacingError("Essa fatura não tem compras para pagar.")
    // Lock the invoice so two payments at the same time cannot both pass the check below.
    await tx.execute(
      sql`SELECT 1 FROM ${cardInvoice} WHERE ${cardInvoice.id} = ${stored.id} FOR UPDATE`,
    )
    const [totals] = await tx
      .select({ total: invoiceTotalSql, paid: invoicePaidSql })
      .from(transaction)
      .where(
        and(
          eq(transaction.userId, userId),
          eq(transaction.invoiceId, stored.id),
          isNull(transaction.deletedAt),
        ),
      )
    const remaining = remainingOf({
      totalCents: BigInt(totals?.total ?? "0"),
      paidCents: BigInt(totals?.paid ?? "0"),
    })
    if (remaining === 0n) throw new UserFacingError("Essa fatura já está paga.")
    if (values.amountCents > remaining) {
      throw new UserFacingError(
        `O valor é maior do que falta pagar nessa fatura (${formatCents(remaining)}).`,
      )
    }
    const invoice = await ensureInvoice(
      tx,
      userId,
      card.id,
      invoiceForMonth(card, values.referenceMonth),
    )
    const transferGroupId = uuidv7()
    const base = {
      userId,
      type: "transfer" as const,
      amountCents: values.amountCents,
      date: values.date,
      reportDate: values.date,
      description: `${invoiceLabel(values.referenceMonth)} · ${card.name}`,
      status: "paid" as const,
      transferGroupId,
    }
    const rows = await tx
      .insert(transaction)
      .values([
        { ...base, direction: "out", accountId: values.accountId },
        { ...base, direction: "in", creditCardId: card.id, invoiceId: invoice.id },
      ])
      .returning({ id: transaction.id })
    await refreshInvoices(tx, userId, [invoice.id])
    return rows.map((r) => r.id)
  })
}

/* ------------------------------------------------------------------ cron */

/**
 * Daily job (spec 6.3): invoices whose closing date has arrived in the user's time zone go
 * from open to closed. Idempotent; returns how many changed.
 */
export async function closeDueInvoices(now: Date = new Date()) {
  const result = await db.execute<{ id: string }>(sql`
    UPDATE ${cardInvoice} AS i SET status = 'closed', updated_at = now()
    WHERE i.status = 'open'
      AND i.closing_date <= (
        ${now.toISOString()}::timestamptz AT TIME ZONE COALESCE(
          (SELECT p.timezone FROM ${userPreferences} AS p WHERE p.user_id = i.user_id),
          'America/Sao_Paulo'
        )
      )::date
    RETURNING i.id
  `)
  return result.rows.length
}
