import "server-only"

import { and, count, desc, eq, gte, inArray, isNull, lte, ne } from "drizzle-orm"
import { addDays, daysBetween, formatMonthLabel, type IsoDate, todayInTimeZone } from "@/lib/dates"
import { formatCents } from "@/lib/money"
import { db } from "@/server/db"
import {
  cardInvoice,
  creditCard,
  notification,
  transaction,
  userPreferences,
} from "@/server/db/schema"
import type { NotificationType } from "@/server/db/schema/planning"
import { type Executor, invoicePaidSql, invoiceTotalSql } from "./invoice-core"

/*
 * In-app notifications (spec 7.11). Every alert has a dedupeKey, unique per user, so checking
 * again (after each mutation, on page loads, in the cron) never repeats it.
 */

export type NewNotification = {
  type: NotificationType
  title: string
  body: string
  link: string | null
  dedupeKey: string
}

/** Creates the notification unless one with the same key exists. Returns true when created. */
export async function notify(ex: Executor, userId: string, n: NewNotification) {
  const rows = await ex
    .insert(notification)
    .values({ userId, ...n })
    .onConflictDoNothing({ target: [notification.userId, notification.dedupeKey] })
    .returning({ id: notification.id })
  return rows.length > 0
}

export async function listNotifications(userId: string, limit = 60) {
  return db
    .select({
      id: notification.id,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      link: notification.link,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
    })
    .from(notification)
    .where(eq(notification.userId, userId))
    .orderBy(desc(notification.createdAt), desc(notification.id))
    .limit(limit)
}

export type NotificationItem = Awaited<ReturnType<typeof listNotifications>>[number]

export async function countUnread(userId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(notification)
    .where(and(eq(notification.userId, userId), isNull(notification.readAt)))
  return row?.n ?? 0
}

/** Marks the given notifications (or all of them, without ids) as read. */
export async function markNotificationsRead(userId: string, ids: string[] | null) {
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notification.userId, userId),
        isNull(notification.readAt),
        ids ? inArray(notification.id, ids) : undefined,
      ),
    )
}

/* ------------------------------------------------------------------ invoices due soon */

/** How many days before the due date the invoice alert shows up. */
const INVOICE_ALERT_DAYS = 3

function dueLabel(dueDate: IsoDate, today: IsoDate) {
  if (dueDate === today) return "vence hoje"
  if (dueDate === addDays(today, 1)) return "vence amanhã"
  return `vence em ${daysBetween(today, dueDate)} dias`
}

/** "Fatura do Roxinho vence em 3 dias" for unpaid invoices due within the next days. */
export async function checkInvoiceDueAlerts(ex: Executor, userId: string, today: IsoDate) {
  const invoices = await ex
    .select({
      id: cardInvoice.id,
      cardId: cardInvoice.creditCardId,
      cardName: creditCard.name,
      referenceMonth: cardInvoice.referenceMonth,
      dueDate: cardInvoice.dueDate,
      total: invoiceTotalSql,
      paid: invoicePaidSql,
    })
    .from(cardInvoice)
    .innerJoin(
      creditCard,
      and(eq(creditCard.userId, cardInvoice.userId), eq(creditCard.id, cardInvoice.creditCardId)),
    )
    .leftJoin(
      transaction,
      and(
        eq(transaction.userId, cardInvoice.userId),
        eq(transaction.invoiceId, cardInvoice.id),
        isNull(transaction.deletedAt),
      ),
    )
    .where(
      and(
        eq(cardInvoice.userId, userId),
        ne(cardInvoice.status, "paid"),
        gte(cardInvoice.dueDate, today),
        lte(cardInvoice.dueDate, addDays(today, INVOICE_ALERT_DAYS)),
      ),
    )
    .groupBy(cardInvoice.id, creditCard.name)
  let created = 0
  for (const i of invoices) {
    const remaining = BigInt(i.total) - BigInt(i.paid)
    if (remaining <= 0n) continue
    const ok = await notify(ex, userId, {
      type: "invoice_due",
      title: `Fatura do ${i.cardName} ${dueLabel(i.dueDate, today)}`,
      body: `Faltam ${formatCents(remaining)} para pagar a fatura de ${formatMonthLabel(i.referenceMonth)}.`,
      link: `/cartoes/${i.cardId}?fatura=${i.referenceMonth}`,
      dedupeKey: `invoice-due:${i.id}`,
    })
    if (ok) created++
  }
  return created
}

/** For page loads: the signed-in user's invoice alerts. */
export function checkUserInvoiceDueAlerts(userId: string, today: IsoDate) {
  return checkInvoiceDueAlerts(db, userId, today)
}

/** Daily cron: invoice alerts for every user with an unpaid invoice due soon, in their zone. */
export async function checkAllInvoiceDueAlerts(now: Date = new Date()) {
  const utcToday = now.toISOString().slice(0, 10)
  const users = await db
    .selectDistinct({ userId: cardInvoice.userId, timezone: userPreferences.timezone })
    .from(cardInvoice)
    .leftJoin(userPreferences, eq(userPreferences.userId, cardInvoice.userId))
    .where(
      and(
        ne(cardInvoice.status, "paid"),
        gte(cardInvoice.dueDate, addDays(utcToday, -1)),
        lte(cardInvoice.dueDate, addDays(utcToday, INVOICE_ALERT_DAYS + 1)),
      ),
    )
  let created = 0
  for (const u of users) {
    const today = todayInTimeZone(u.timezone ?? "America/Sao_Paulo", now)
    created += await checkInvoiceDueAlerts(db, u.userId, today)
  }
  return created
}
