import "server-only"

import { and, asc, eq, inArray, isNotNull, isNull, lte } from "drizzle-orm"
import { cache } from "react"
import { addDays, type IsoDate } from "@/lib/dates"
import { getCardOverviews } from "@/server/data/credit-cards"
import { listRecurrences } from "@/server/data/recurrences"
import { db } from "@/server/db"
import { category, transaction } from "@/server/db/schema"

/*
 * Home screen helpers (spec 7.3). Each section of the dashboard streams on its own; shared
 * reads are cached per request.
 */

export const cachedCardOverviews = cache((userId: string, today: IsoDate) =>
  getCardOverviews(userId, today, { includeArchived: false }),
)

export type UpcomingBill = {
  key: string
  kind: "pending" | "recurrence" | "invoice"
  date: IsoDate
  type: "expense" | "income"
  description: string
  amountCents: bigint
  icon: string
  color: number
  href: string
  overdue: boolean
}

/**
 * What is coming in the next `days` days: pending account transactions (overdue ones too),
 * recurring occurrences not created yet and card invoices with something left to pay.
 */
export async function getUpcomingBills(userId: string, today: IsoDate, days = 15) {
  const until = addDays(today, days)
  const [pending, recurrences, cards] = await Promise.all([
    db
      .select({
        id: transaction.id,
        date: transaction.date,
        type: transaction.type,
        description: transaction.description,
        amountCents: transaction.amountCents,
        icon: category.icon,
        color: category.color,
        name: category.name,
      })
      .from(transaction)
      .leftJoin(
        category,
        and(eq(category.userId, transaction.userId), eq(category.id, transaction.categoryId)),
      )
      .where(
        and(
          eq(transaction.userId, userId),
          isNull(transaction.deletedAt),
          eq(transaction.status, "pending"),
          inArray(transaction.type, ["expense", "income"]),
          isNotNull(transaction.accountId),
          lte(transaction.date, until),
        ),
      )
      .orderBy(asc(transaction.date))
      .limit(20),
    listRecurrences(userId, today),
    cachedCardOverviews(userId, today),
  ])

  const bills: UpcomingBill[] = pending.map((p) => ({
    key: `t:${p.id}`,
    kind: "pending",
    date: p.date,
    type: p.type as "expense" | "income",
    description: p.description || p.name || "Lançamento",
    amountCents: p.amountCents,
    icon: p.icon ?? "other",
    color: p.color ?? 12,
    href: "/transacoes?status=pendente&periodo=tudo",
    overdue: p.date < today,
  }))
  for (const r of recurrences.upcoming) {
    if (r.date > until || r.date <= today) continue
    bills.push({
      key: `r:${r.ruleId}:${r.date}`,
      kind: "recurrence",
      date: r.date,
      type: r.type as "expense" | "income",
      description: r.description || r.categoryName || "Recorrência",
      amountCents: r.amountCents,
      icon: r.categoryIcon ?? "repeat",
      color: r.categoryColor ?? 12,
      href: "/recorrentes",
      overdue: false,
    })
  }
  for (const c of cards) {
    for (const inv of [c.toPay, c.current]) {
      if (!inv || inv.remainingCents <= 0n || inv.dueDate > until) continue
      if (bills.some((b) => b.key === `i:${c.card.id}:${inv.referenceMonth}`)) continue
      bills.push({
        key: `i:${c.card.id}:${inv.referenceMonth}`,
        kind: "invoice",
        date: inv.dueDate,
        type: "expense",
        description: `Fatura do ${c.card.name}`,
        amountCents: inv.remainingCents,
        icon: "creditCard",
        color: c.card.color,
        href: `/cartoes/${c.card.id}?fatura=${inv.referenceMonth}`,
        overdue: inv.dueDate < today,
      })
    }
  }
  return bills.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1)).slice(0, 8)
}
