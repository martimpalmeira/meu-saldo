import "server-only"

import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import type { db } from "@/server/db"
import { cardInvoice, creditCard, transaction } from "@/server/db/schema"
import type { InvoicePeriod } from "@/lib/invoice"
import { NotFoundError, UserFacingError } from "@/server/errors"

/*
 * Invoice bookkeeping shared by the transactions and the cards data layers. Invoice totals are
 * never stored: total = the card's purchases (out rows), paid = the paid card legs of payments
 * (in rows). Every mutation that touches card rows calls refreshInvoices for the invoices involved.
 */

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
export type Executor = Tx | typeof db

export type CardRef = { id: string; name: string; closingDay: number; dueDay: number }

export async function requireCard(
  ex: Executor,
  userId: string,
  cardId: string,
  allowArchived: boolean,
): Promise<CardRef> {
  const [row] = await ex
    .select({
      id: creditCard.id,
      name: creditCard.name,
      closingDay: creditCard.closingDay,
      dueDay: creditCard.dueDay,
      archivedAt: creditCard.archivedAt,
    })
    .from(creditCard)
    .where(and(eq(creditCard.userId, userId), eq(creditCard.id, cardId)))
  if (!row) throw new NotFoundError("Não encontramos esse cartão.")
  if (row.archivedAt && !allowArchived) {
    throw new UserFacingError("Esse cartão está arquivado. Restaure-o para usar de novo.")
  }
  return row
}

/**
 * The invoice of the card for the period, created if missing. An existing invoice keeps its
 * stored dates (they do not move if the card's closing or due day changes later).
 */
export async function ensureInvoice(
  ex: Executor,
  userId: string,
  cardId: string,
  period: InvoicePeriod,
) {
  await ex
    .insert(cardInvoice)
    .values({ userId, creditCardId: cardId, ...period })
    .onConflictDoNothing({
      target: [cardInvoice.userId, cardInvoice.creditCardId, cardInvoice.referenceMonth],
    })
  const [row] = await ex
    .select()
    .from(cardInvoice)
    .where(
      and(
        eq(cardInvoice.userId, userId),
        eq(cardInvoice.creditCardId, cardId),
        eq(cardInvoice.referenceMonth, period.referenceMonth),
      ),
    )
  return row!
}

/** Totals of invoices: purchases and paid payments of live rows. */
export const invoiceTotalSql = sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.direction} = 'out'), 0)`
export const invoicePaidSql = sql<string>`COALESCE(SUM(${transaction.amountCents}) FILTER (WHERE ${transaction.direction} = 'in' AND ${transaction.status} = 'paid'), 0)`

/**
 * Recomputes the stored status of invoices from their totals: paid when the payments cover a
 * positive total, otherwise closed from the closing date on, open before it.
 */
export async function refreshInvoices(ex: Executor, userId: string, invoiceIds: Iterable<string>) {
  const ids = [...new Set(invoiceIds)]
  if (ids.length === 0) return
  const totals = await ex
    .select({
      id: cardInvoice.id,
      status: cardInvoice.status,
      closingDate: cardInvoice.closingDate,
      total: invoiceTotalSql,
      paid: invoicePaidSql,
      today: sql<string>`current_date::text`,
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
    .where(and(eq(cardInvoice.userId, userId), inArray(cardInvoice.id, ids)))
    .groupBy(cardInvoice.id)
  for (const t of totals) {
    const total = BigInt(t.total)
    const paid = BigInt(t.paid)
    const status =
      total > 0n && paid >= total ? "paid" : t.closingDate <= t.today ? "closed" : "open"
    if (status === t.status) continue
    await ex
      .update(cardInvoice)
      .set({ status, paidAt: status === "paid" ? new Date() : null })
      .where(and(eq(cardInvoice.userId, userId), eq(cardInvoice.id, t.id)))
  }
}

/** Invoices referenced by the given transaction ids (deleted rows included). */
export async function invoicesOf(ex: Executor, userId: string, ids: string[]) {
  if (ids.length === 0) return []
  const rows = await ex
    .selectDistinct({ invoiceId: transaction.invoiceId })
    .from(transaction)
    .where(and(eq(transaction.userId, userId), inArray(transaction.id, ids)))
  return rows.map((r) => r.invoiceId).filter((i): i is string => i !== null)
}
