import "server-only"

import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm"
import { cache } from "react"
import { addDays, type IsoDate, todayInTimeZone } from "@/lib/dates"
import { invoiceForPurchase } from "@/lib/invoice"
import {
  describeSchedule,
  monthlyEquivalent,
  nextOnOrAfter,
  occurrencesBetween,
  type Schedule,
} from "@/lib/recurrence"
import type { RecurringRuleInput } from "@/lib/validators/recurrences"
import type { InstallmentScope, RepeatInput } from "@/lib/validators/transactions"
import { db } from "@/server/db"
import {
  category,
  creditCard,
  financialAccount,
  recurringRule,
  transaction,
  userPreferences,
} from "@/server/db/schema"
import { NotFoundError, UserFacingError } from "@/server/errors"
import { checkBudgetAlerts } from "./budgets"
import { type Executor, ensureInvoice, refreshInvoices, requireCard } from "./invoice-core"
import { DEFAULT_TIME_ZONE, userToday } from "./today"

/*
 * Recurring transactions (spec 6.4). A rule is a template plus a schedule; occurrences are
 * ordinary transactions pointing to it, created on their date ("today" in the user's time zone)
 * by the daily cron and when the user opens the app. Idempotency: unique (recurringRuleId, date)
 * plus the rule row locked while generating, so running twice never duplicates anything.
 */

export type RuleRow = typeof recurringRule.$inferSelect
type NewTransaction = typeof transaction.$inferInsert

/** Occurrences created per rule in one run; a rule far behind catches up on the next runs. */
const MAX_PER_RUN = 400

/** Schedule as the generator sees it: the "até quando" date and the "encerrada" date combined. */
export function scheduleOf(
  rule: Pick<RuleRow, "frequency" | "interval" | "startDate" | "endDate" | "endedOn">,
): Schedule {
  const ended = rule.endedOn ? addDays(rule.endedOn, -1) : null
  const endDate =
    rule.endDate && ended ? (rule.endDate < ended ? rule.endDate : ended) : (rule.endDate ?? ended)
  return { frequency: rule.frequency, interval: rule.interval, startDate: rule.startDate, endDate }
}

async function occurrenceRow(ex: Executor, rule: RuleRow, date: IsoDate): Promise<NewTransaction> {
  const base = {
    userId: rule.userId,
    type: rule.type,
    direction: rule.type === "income" ? ("in" as const) : ("out" as const),
    amountCents: rule.amountCents,
    date,
    description: rule.description,
    notes: rule.notes,
    tags: rule.tags,
    categoryId: rule.categoryId,
    recurringRuleId: rule.id,
  }
  if (rule.creditCardId) {
    const card = await requireCard(ex, rule.userId, rule.creditCardId, true)
    const invoice = await ensureInvoice(ex, rule.userId, card.id, invoiceForPurchase(card, date))
    return {
      ...base,
      status: "paid",
      reportDate: invoice.dueDate,
      creditCardId: card.id,
      invoiceId: invoice.id,
    }
  }
  return {
    ...base,
    status: rule.autoMarkAsPaid ? "paid" : "pending",
    reportDate: date,
    accountId: rule.accountId,
  }
}

/**
 * Creates the rule's occurrences due up to `today` and moves nextOccurrenceDate forward.
 * Must run inside a transaction: the rule row is locked, so concurrent runs wait and then find
 * nothing left to do.
 */
async function generateRule(tx: Executor, userId: string, ruleId: string, today: IsoDate) {
  const [rule] = await tx
    .select()
    .from(recurringRule)
    .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, ruleId)))
    .for("update")
  if (!rule || !rule.active || !rule.nextOccurrenceDate || rule.nextOccurrenceDate > today) return 0
  const schedule = scheduleOf(rule)
  const dates = occurrencesBetween(schedule, rule.nextOccurrenceDate, today).slice(0, MAX_PER_RUN)
  const invoices = new Set<string>()
  let created = 0
  for (const date of dates) {
    const inserted = await tx
      .insert(transaction)
      .values(await occurrenceRow(tx, rule, date))
      .onConflictDoNothing({ target: [transaction.recurringRuleId, transaction.date] })
      .returning({ invoiceId: transaction.invoiceId })
    created += inserted.length
    for (const r of inserted) if (r.invoiceId) invoices.add(r.invoiceId)
  }
  const capped = dates.length === MAX_PER_RUN
  const from = capped ? addDays(dates.at(-1)!, 1) : addDays(today, 1)
  await tx
    .update(recurringRule)
    .set({ nextOccurrenceDate: nextOnOrAfter(schedule, from) })
    .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, rule.id)))
  await refreshInvoices(tx, userId, invoices)
  return created
}

/** Generates the rules, then checks the budget alerts of users who got new expenses. */
async function generateRules(rules: { id: string; userId: string; today: IsoDate }[]) {
  let created = 0
  const touched = new Map<string, IsoDate>()
  for (const r of rules) {
    const n = await db.transaction((tx) => generateRule(tx, r.userId, r.id, r.today))
    if (n > 0) touched.set(r.userId, r.today)
    created += n
  }
  for (const [userId, today] of touched) await checkBudgetAlerts(db, userId, today)
  return created
}

/** Catches up the user's rules (called when pages that show money load). Idempotent. */
export async function syncRecurrences(userId: string, today: IsoDate) {
  const due = await db
    .select({ id: recurringRule.id })
    .from(recurringRule)
    .where(
      and(
        eq(recurringRule.userId, userId),
        eq(recurringRule.active, true),
        lte(recurringRule.nextOccurrenceDate, today),
      ),
    )
  if (due.length === 0) return 0
  return generateRules(due.map((r) => ({ id: r.id, userId, today })))
}

/** Daily cron: every user's due rules, each in the user's own time zone. Idempotent. */
export async function generateDueRecurrences(now: Date = new Date()) {
  const due = await db
    .select({
      id: recurringRule.id,
      userId: recurringRule.userId,
      next: recurringRule.nextOccurrenceDate,
      timezone: userPreferences.timezone,
    })
    .from(recurringRule)
    .leftJoin(userPreferences, eq(userPreferences.userId, recurringRule.userId))
    .where(
      and(
        eq(recurringRule.active, true),
        // Rough cut (no time zone is more than a day ahead of UTC); refined below per user.
        lte(recurringRule.nextOccurrenceDate, addDays(now.toISOString().slice(0, 10), 1)),
      ),
    )
  const rules = due
    .map((r) => ({
      id: r.id,
      userId: r.userId,
      next: r.next!,
      today: todayInTimeZone(r.timezone ?? DEFAULT_TIME_ZONE, now),
    }))
    .filter((r) => r.next <= r.today)
  return generateRules(rules)
}

/* ------------------------------------------------------------------ creation from the form */

/**
 * Creates the rule behind a transaction saved with "Repetir". The transaction itself is the
 * first occurrence (its date is the start date); later ones up to today are generated now.
 */
export async function createRule(
  tx: Executor,
  userId: string,
  input: {
    type: "expense" | "income"
    amountCents: bigint
    date: IsoDate
    description: string
    notes: string | null
    tags: string[]
    categoryId: string
    accountId: string | null
    creditCardId: string | null
  },
  repeat: RepeatInput,
) {
  const schedule: Schedule = {
    frequency: repeat.frequency,
    interval: repeat.interval,
    startDate: input.date,
    endDate: repeat.endDate,
  }
  const [rule] = await tx
    .insert(recurringRule)
    .values({
      userId,
      type: input.type,
      amountCents: input.amountCents,
      description: input.description,
      notes: input.notes,
      tags: input.tags,
      categoryId: input.categoryId,
      accountId: input.creditCardId ? null : input.accountId,
      creditCardId: input.creditCardId,
      frequency: repeat.frequency,
      interval: repeat.interval,
      startDate: input.date,
      endDate: repeat.endDate,
      autoMarkAsPaid: input.creditCardId ? true : repeat.autoMarkAsPaid,
      nextOccurrenceDate: nextOnOrAfter(schedule, addDays(input.date, 1)),
    })
    .returning()
  return rule!
}

/** Generates what is due for one rule right away (after creating, editing or resuming it). */
export async function catchUpRule(tx: Executor, userId: string, ruleId: string) {
  return generateRule(tx, userId, ruleId, await userToday(tx, userId))
}

/* ------------------------------------------------------------------ occurrences and scopes */

/**
 * Live occurrences of a rule in the scope of an edit or deletion made on the one dated `date`:
 * "following" = this one and the later ones; "all" ("todas as futuras") = those plus the
 * earlier ones still pending (bills not paid yet). Paid history before it never changes.
 */
export async function occurrencesInScope(
  ex: Executor,
  userId: string,
  ruleId: string,
  date: IsoDate,
  scope: Exclude<InstallmentScope, "single">,
) {
  return ex
    .select()
    .from(transaction)
    .where(
      and(
        eq(transaction.userId, userId),
        isNull(transaction.deletedAt),
        eq(transaction.recurringRuleId, ruleId),
        scope === "following"
          ? gte(transaction.date, date)
          : or(gte(transaction.date, date), eq(transaction.status, "pending")),
      ),
    )
}

/** Ends a rule so that nothing is generated on or after `from` (keeps an earlier end). */
export async function endRuleFrom(ex: Executor, userId: string, ruleId: string, from: IsoDate) {
  const [rule] = await ex
    .select({ endedOn: recurringRule.endedOn })
    .from(recurringRule)
    .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, ruleId)))
  if (!rule) return
  await ex
    .update(recurringRule)
    .set({
      endedOn: rule.endedOn && rule.endedOn < from ? rule.endedOn : from,
      nextOccurrenceDate: null,
    })
    .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, ruleId)))
}

/**
 * After "Desfazer" brings back occurrences: a rule that was ended by deleting them ("esta e as
 * próximas") is reopened, and generation resumes after its latest occurrence.
 */
export async function reopenRulesFor(ex: Executor, userId: string, restoredIds: string[]) {
  if (restoredIds.length === 0) return
  const restored = await ex
    .select({ ruleId: transaction.recurringRuleId, date: transaction.date })
    .from(transaction)
    .where(
      and(
        eq(transaction.userId, userId),
        inArray(transaction.id, restoredIds),
        isNotNull(transaction.recurringRuleId),
      ),
    )
  const latestRestored = new Map<string, IsoDate>()
  for (const r of restored) {
    const prev = latestRestored.get(r.ruleId!)
    if (!prev || r.date > prev) latestRestored.set(r.ruleId!, r.date)
  }
  for (const [ruleId, date] of latestRestored) {
    const [rule] = await ex
      .select()
      .from(recurringRule)
      .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, ruleId)))
    if (!rule?.endedOn || date < rule.endedOn) continue
    const [latest] = await ex
      .select({ date: transaction.date })
      .from(transaction)
      .where(and(eq(transaction.userId, userId), eq(transaction.recurringRuleId, ruleId)))
      .orderBy(desc(transaction.date))
      .limit(1)
    const schedule = scheduleOf({ ...rule, endedOn: null })
    await ex
      .update(recurringRule)
      .set({
        endedOn: null,
        nextOccurrenceDate: nextOnOrAfter(
          schedule,
          latest ? addDays(latest.date, 1) : rule.startDate,
        ),
      })
      .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, ruleId)))
    await catchUpRule(ex, userId, ruleId)
  }
}

/* ------------------------------------------------------------------ "Recorrentes" screen */

export type RecurrenceState = "active" | "paused" | "ended"

/** Memoized per request: the home screen and the report both need it. */
export const listRecurrences = cache(async (userId: string, today: IsoDate) => {
  const rows = await db
    .select({
      rule: recurringRule,
      categoryName: category.name,
      categoryIcon: category.icon,
      categoryColor: category.color,
      accountName: financialAccount.name,
      cardName: creditCard.name,
    })
    .from(recurringRule)
    .leftJoin(
      category,
      and(eq(category.userId, recurringRule.userId), eq(category.id, recurringRule.categoryId)),
    )
    .leftJoin(
      financialAccount,
      and(
        eq(financialAccount.userId, recurringRule.userId),
        eq(financialAccount.id, recurringRule.accountId),
      ),
    )
    .leftJoin(
      creditCard,
      and(
        eq(creditCard.userId, recurringRule.userId),
        eq(creditCard.id, recurringRule.creditCardId),
      ),
    )
    .where(eq(recurringRule.userId, userId))
    .orderBy(asc(recurringRule.nextOccurrenceDate), asc(recurringRule.createdAt))

  const items = rows.map(({ rule, ...names }) => {
    const schedule = scheduleOf(rule)
    // A paused rule shows when it would come back if resumed today.
    const ifResumed = nextOnOrAfter(schedule, today)
    const state: RecurrenceState =
      rule.endedOn || !rule.nextOccurrenceDate || (!rule.active && !ifResumed)
        ? "ended"
        : rule.active
          ? "active"
          : "paused"
    const next = state === "ended" ? null : state === "paused" ? ifResumed : rule.nextOccurrenceDate
    return {
      ...names,
      id: rule.id,
      type: rule.type,
      amountCents: rule.amountCents,
      description: rule.description,
      categoryId: rule.categoryId,
      accountId: rule.accountId,
      creditCardId: rule.creditCardId,
      frequency: rule.frequency,
      interval: rule.interval,
      startDate: rule.startDate,
      endDate: rule.endDate,
      autoMarkAsPaid: rule.autoMarkAsPaid,
      state,
      nextDate: next,
      label: describeSchedule(rule),
      monthlyCents: monthlyEquivalent(rule.amountCents, rule.frequency, rule.interval),
      schedule,
    }
  })

  const live = items.filter((i) => i.state === "active")
  const sum = (type: "expense" | "income") =>
    live.filter((i) => i.type === type).reduce((acc, i) => acc + i.monthlyCents, 0n)

  // Next 30 days, computed from the schedules (occurrences are only created on their date).
  const until = addDays(today, 30)
  const upcoming = live
    .flatMap((i) =>
      i.nextDate
        ? occurrencesBetween(i.schedule, i.nextDate, until).map((date) => ({
            ruleId: i.id,
            date,
            type: i.type,
            amountCents: i.amountCents,
            description: i.description,
            categoryName: i.categoryName,
            categoryIcon: i.categoryIcon,
            categoryColor: i.categoryColor,
          }))
        : [],
    )
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? -1 : 1))

  return {
    rules: items.map(({ schedule: _schedule, ...rest }) => rest),
    monthlyExpenseCents: sum("expense"),
    monthlyIncomeCents: sum("income"),
    upcoming,
  }
})

export type RecurrenceListItem = Awaited<ReturnType<typeof listRecurrences>>["rules"][number]
export type UpcomingOccurrence = Awaited<ReturnType<typeof listRecurrences>>["upcoming"][number]

async function requireRule(ex: Executor, userId: string, id: string) {
  const [rule] = await ex
    .select()
    .from(recurringRule)
    .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, id)))
    .for("update")
  if (!rule) throw new NotFoundError("Não encontramos essa recorrência.")
  return rule
}

const ENDED = "Essa recorrência foi encerrada. Para repetir de novo, crie outra."

/**
 * Edits the rule (spec 7.9). Changes apply to the occurrences not created yet; the ones already
 * in the list stay as they are (edit them there with "esta e as próximas"). Changing the
 * frequency or the next date moves the schedule to start on that date.
 */
export async function updateRule(userId: string, values: RecurringRuleInput) {
  return db.transaction(async (tx) => {
    const rule = await requireRule(tx, userId, values.id)
    if (rule.endedOn || !rule.nextOccurrenceDate) throw new UserFacingError(ENDED)
    const today = await userToday(tx, userId)
    if (values.creditCardId && rule.type === "income") {
      throw new UserFacingError("Receitas entram numa conta, não no cartão.")
    }
    await validateRuleRefs(tx, userId, rule, values)

    const reschedule =
      values.frequency !== rule.frequency ||
      values.interval !== rule.interval ||
      values.nextDate !== rule.nextOccurrenceDate
    if (reschedule && values.nextDate < today) {
      throw new UserFacingError("A próxima data precisa ser hoje ou depois.")
    }
    const startDate = reschedule ? values.nextDate : rule.startDate
    if (values.endDate && values.endDate < startDate) {
      throw new UserFacingError("A data final precisa ser depois da próxima data.")
    }
    const schedule: Schedule = {
      frequency: values.frequency,
      interval: values.interval,
      startDate,
      endDate: values.endDate,
    }
    await tx
      .update(recurringRule)
      .set({
        amountCents: values.amountCents,
        description: values.description,
        categoryId: values.categoryId,
        accountId: values.accountId,
        creditCardId: values.creditCardId,
        autoMarkAsPaid: values.creditCardId ? true : values.autoMarkAsPaid,
        frequency: values.frequency,
        interval: values.interval,
        startDate,
        endDate: values.endDate,
        nextOccurrenceDate: nextOnOrAfter(
          schedule,
          reschedule ? values.nextDate : rule.nextOccurrenceDate,
        ),
      })
      .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, rule.id)))
    await catchUpRule(tx, userId, rule.id)
  })
}

async function validateRuleRefs(
  tx: Executor,
  userId: string,
  rule: RuleRow,
  values: Pick<RecurringRuleInput, "categoryId" | "accountId" | "creditCardId">,
) {
  const [cat] = await tx
    .select({ kind: category.kind, archivedAt: category.archivedAt })
    .from(category)
    .where(and(eq(category.userId, userId), eq(category.id, values.categoryId)))
  if (!cat) throw new NotFoundError("Não encontramos essa categoria.")
  if (cat.kind !== rule.type) {
    throw new UserFacingError(
      rule.type === "expense"
        ? "Escolha uma categoria de despesa."
        : "Escolha uma categoria de receita.",
    )
  }
  if (cat.archivedAt && values.categoryId !== rule.categoryId) {
    throw new UserFacingError("Essa categoria está arquivada. Restaure-a para usar de novo.")
  }
  if (values.creditCardId) {
    await requireCard(tx, userId, values.creditCardId, values.creditCardId === rule.creditCardId)
    return
  }
  const [account] = await tx
    .select({ archivedAt: financialAccount.archivedAt })
    .from(financialAccount)
    .where(and(eq(financialAccount.userId, userId), eq(financialAccount.id, values.accountId!)))
  if (!account) throw new NotFoundError("Não encontramos essa conta.")
  if (account.archivedAt && values.accountId !== rule.accountId) {
    throw new UserFacingError("Essa conta está arquivada. Restaure-a para usar de novo.")
  }
}

/** Pauses (nothing is created) or resumes (from today on; the paused period is skipped). */
export async function setRulePaused(userId: string, id: string, paused: boolean) {
  await db.transaction(async (tx) => {
    const rule = await requireRule(tx, userId, id)
    if (rule.endedOn || !rule.nextOccurrenceDate) throw new UserFacingError(ENDED)
    if (paused) {
      await tx
        .update(recurringRule)
        .set({ active: false })
        .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, id)))
      return
    }
    // Skips what fell in the paused period; a rule paused before its next date keeps it.
    const today = await userToday(tx, userId)
    const from = rule.nextOccurrenceDate > today ? rule.nextOccurrenceDate : today
    const next = nextOnOrAfter(scheduleOf(rule), from)
    await tx
      .update(recurringRule)
      .set({ active: true, nextOccurrenceDate: next })
      .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, id)))
    await catchUpRule(tx, userId, id)
  })
}

/** "Encerrar": nothing more is created after today; what is in the list stays. */
export async function endRule(userId: string, id: string) {
  await db.transaction(async (tx) => {
    const rule = await requireRule(tx, userId, id)
    if (rule.endedOn) return
    await endRuleFrom(tx, userId, id, addDays(await userToday(tx, userId), 1))
  })
}

/**
 * Deletes the rule. Transactions it already created stay in the list (they only lose the
 * "recorrente" mark).
 */
export async function deleteRule(userId: string, id: string) {
  await db.transaction(async (tx) => {
    await requireRule(tx, userId, id)
    await tx
      .update(transaction)
      .set({ recurringRuleId: null })
      .where(and(eq(transaction.userId, userId), eq(transaction.recurringRuleId, id)))
    await tx
      .delete(recurringRule)
      .where(and(eq(recurringRule.userId, userId), eq(recurringRule.id, id)))
  })
}

/** Rules that use an account or a card (blocks deleting them). */
export async function rulesUsing(
  ex: Executor,
  userId: string,
  ref: { accountId?: string; creditCardId?: string },
) {
  const [row] = await ex
    .select({ count: sql<number>`count(*)::int` })
    .from(recurringRule)
    .where(
      and(
        eq(recurringRule.userId, userId),
        ref.accountId
          ? eq(recurringRule.accountId, ref.accountId)
          : eq(recurringRule.creditCardId, ref.creditCardId!),
      ),
    )
  return row?.count ?? 0
}
