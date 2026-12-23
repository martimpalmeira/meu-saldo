import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { createdAt, id, updatedAt } from "./_helpers"
import { user } from "./auth"

/*
 * Domain tables. Every table carries userId; references between a user's own rows use
 * composite foreign keys (user_id, x_id) -> (user_id, id), so the database itself refuses a
 * link to another user's row, on top of the checks in the data layer.
 */

export const ACCOUNT_TYPES = ["checking", "savings", "cash", "investment", "other"] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]
export const accountType = pgEnum("account_type", ACCOUNT_TYPES)

export const CATEGORY_KINDS = ["expense", "income"] as const
export type CategoryKind = (typeof CATEGORY_KINDS)[number]
export const categoryKind = pgEnum("category_kind", CATEGORY_KINDS)

export const BUDGET_GROUPS = ["essentials", "lifestyle", "savings"] as const
export type BudgetGroup = (typeof BUDGET_GROUPS)[number]
export const budgetGroup = pgEnum("budget_group", BUDGET_GROUPS)

const colorCheck = (name: string, column: AnyPgColumn) =>
  check(name, sql`${column} BETWEEN 1 AND 12`)

/** Bank accounts, wallets and investments (spec 5: FinancialAccount). */
export const financialAccount = pgTable(
  "financial_account",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    type: accountType().notNull(),
    initialBalanceCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    /** Category palette key (1-12), resolved to a themed color at render time. */
    color: smallint().notNull(),
    icon: text().notNull(),
    includeInTotal: boolean().notNull().default(true),
    sortOrder: integer().notNull().default(0),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("financial_account_user_id_id").on(t.userId, t.id),
    index("financial_account_user_sort_idx").on(t.userId, t.sortOrder),
    colorCheck("financial_account_color", t.color),
  ],
)

/** Credit cards (spec 5: CreditCard). Invoices and purchases arrive in Fase 4. */
export const creditCard = pgTable(
  "credit_card",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    limitCents: bigint({ mode: "bigint" }).notNull(),
    closingDay: smallint().notNull(),
    dueDay: smallint().notNull(),
    defaultPaymentAccountId: uuid(),
    color: smallint().notNull(),
    icon: text().notNull(),
    sortOrder: integer().notNull().default(0),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("credit_card_user_id_id").on(t.userId, t.id),
    index("credit_card_user_sort_idx").on(t.userId, t.sortOrder),
    foreignKey({
      name: "credit_card_payment_account_fk",
      columns: [t.userId, t.defaultPaymentAccountId],
      foreignColumns: [financialAccount.userId, financialAccount.id],
    }),
    check("credit_card_closing_day", sql`${t.closingDay} BETWEEN 1 AND 31`),
    check("credit_card_due_day", sql`${t.dueDay} BETWEEN 1 AND 31`),
    check("credit_card_limit", sql`${t.limitCents} >= 0`),
    colorCheck("credit_card_color", t.color),
  ],
)

/** Expense and income categories, with one level of subcategories (spec 5 / 6.7). */
export const category = pgTable(
  "category",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    kind: categoryKind().notNull(),
    icon: text().notNull(),
    color: smallint().notNull(),
    parentId: uuid(),
    /** 50/30/20 group; expenses only. */
    budgetGroup: budgetGroup(),
    sortOrder: integer().notNull().default(0),
    archivedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("category_user_id_id").on(t.userId, t.id),
    index("category_user_kind_sort_idx").on(t.userId, t.kind, t.sortOrder),
    index("category_user_parent_idx").on(t.userId, t.parentId),
    foreignKey({
      name: "category_parent_fk",
      columns: [t.userId, t.parentId],
      foreignColumns: [t.userId, t.id],
    }).onDelete("cascade"),
    check("category_not_own_parent", sql`${t.parentId} IS NULL OR ${t.parentId} <> ${t.id}`),
    check(
      "category_budget_group_expense_only",
      sql`${t.kind} = 'expense' OR ${t.budgetGroup} IS NULL`,
    ),
    colorCheck("category_color", t.color),
  ],
)

export const TRANSACTION_TYPES = ["expense", "income", "transfer"] as const
export type TransactionType = (typeof TRANSACTION_TYPES)[number]
export const transactionType = pgEnum("transaction_type", TRANSACTION_TYPES)

export const TRANSACTION_STATUSES = ["paid", "pending"] as const
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number]
export const transactionStatus = pgEnum("transaction_status", TRANSACTION_STATUSES)

/** Money in (+) or out (−) of the account/card of the row. Fixed for expenses and incomes. */
export const FLOW_DIRECTIONS = ["in", "out"] as const
export type FlowDirection = (typeof FLOW_DIRECTIONS)[number]
export const flowDirection = pgEnum("flow_direction", FLOW_DIRECTIONS)

export const INVOICE_STATUSES = ["open", "closed", "paid"] as const
export type StoredInvoiceStatus = (typeof INVOICE_STATUSES)[number]
export const invoiceStatus = pgEnum("invoice_status", INVOICE_STATUSES)

/**
 * Credit card invoice (spec 5 / 6.3), created when the first purchase or payment needs it.
 * referenceMonth is the month of the due date. Totals are not stored: they are the sum of the
 * card's purchases (out) and payments (in) linked to the invoice, so they can never drift.
 * status is kept up to date by the data layer and the daily cron (open -> closed).
 */
export const cardInvoice = pgTable(
  "card_invoice",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    creditCardId: uuid().notNull(),
    referenceMonth: varchar({ length: 7 }).notNull(),
    closingDate: date({ mode: "string" }).notNull(),
    dueDate: date({ mode: "string" }).notNull(),
    status: invoiceStatus().notNull().default("open"),
    paidAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("card_invoice_user_id_id").on(t.userId, t.id),
    unique("card_invoice_user_card_id").on(t.userId, t.creditCardId, t.id),
    unique("card_invoice_card_month").on(t.userId, t.creditCardId, t.referenceMonth),
    index("card_invoice_user_due_idx").on(t.userId, t.dueDate),
    index("card_invoice_status_closing_idx").on(t.status, t.closingDate),
    foreignKey({
      name: "card_invoice_card_fk",
      columns: [t.userId, t.creditCardId],
      foreignColumns: [creditCard.userId, creditCard.id],
    }).onDelete("cascade"),
    check("card_invoice_month", sql`${t.referenceMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check("card_invoice_dates", sql`${t.closingDate} <= ${t.dueDate}`),
  ],
)

export const RECURRENCE_FREQUENCIES = ["weekly", "monthly", "yearly"] as const
export const recurrenceFrequency = pgEnum("recurrence_frequency", RECURRENCE_FREQUENCIES)

/**
 * Recurring transaction (spec 5 / 6.4): a template plus a schedule. Occurrences are generated
 * by the daily cron up to "today" (user's time zone) as transactions pointing to the rule.
 * nextOccurrenceDate is the next date to generate; null once the rule has ended. A paused rule
 * has active = false. endDate is the schedule's own end ("até quando"); endedOn is set when the
 * user ends the rule (no occurrence on or after it), kept apart so "Desfazer" can reopen it.
 * Only expenses (account or card) and incomes (account) repeat.
 */
export const recurringRule = pgTable(
  "recurring_rule",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: transactionType().notNull(),
    amountCents: bigint({ mode: "bigint" }).notNull(),
    description: text().notNull().default(""),
    notes: text(),
    tags: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    categoryId: uuid().notNull(),
    accountId: uuid(),
    creditCardId: uuid(),
    frequency: recurrenceFrequency().notNull(),
    interval: smallint().notNull().default(1),
    startDate: date({ mode: "string" }).notNull(),
    endDate: date({ mode: "string" }),
    endedOn: date({ mode: "string" }),
    nextOccurrenceDate: date({ mode: "string" }),
    autoMarkAsPaid: boolean().notNull().default(false),
    active: boolean().notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("recurring_rule_user_id_id").on(t.userId, t.id),
    index("recurring_rule_due_idx").on(t.active, t.nextOccurrenceDate),
    index("recurring_rule_user_idx").on(t.userId, t.nextOccurrenceDate),
    foreignKey({
      name: "recurring_rule_category_fk",
      columns: [t.userId, t.categoryId],
      foreignColumns: [category.userId, category.id],
    }),
    foreignKey({
      name: "recurring_rule_account_fk",
      columns: [t.userId, t.accountId],
      foreignColumns: [financialAccount.userId, financialAccount.id],
    }),
    foreignKey({
      name: "recurring_rule_credit_card_fk",
      columns: [t.userId, t.creditCardId],
      foreignColumns: [creditCard.userId, creditCard.id],
    }),
    check("recurring_rule_type", sql`${t.type} IN ('expense', 'income')`),
    check("recurring_rule_amount_positive", sql`${t.amountCents} > 0`),
    check("recurring_rule_one_source", sql`num_nonnulls(${t.accountId}, ${t.creditCardId}) = 1`),
    check("recurring_rule_card_expense", sql`${t.creditCardId} IS NULL OR ${t.type} = 'expense'`),
    check("recurring_rule_interval", sql`${t.interval} BETWEEN 1 AND 52`),
    check("recurring_rule_end", sql`${t.endDate} IS NULL OR ${t.endDate} >= ${t.startDate}`),
  ],
)

/**
 * Transactions (spec 5). A transfer is two rows (one "out", one "in") sharing transferGroupId.
 * amountCents is always positive; direction gives the sign. Rows are soft-deleted (deletedAt) so
 * "Desfazer" can restore them; the data layer ignores deleted rows and purges old ones.
 * Card rows (purchases, and the card leg of an invoice payment) always point to an invoice of the
 * same card. Installments share installmentGroupId and are numbered 1..installmentTotal.
 * Occurrences of a recurring rule point to it (one per rule and date).
 */
export const transaction = pgTable(
  "transaction",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: transactionType().notNull(),
    direction: flowDirection().notNull(),
    amountCents: bigint({ mode: "bigint" }).notNull(),
    /** Calendar date of the transaction (no time, no time zone). */
    date: date({ mode: "string" }).notNull(),
    /** Date used by reports (spec 6.3): equals date for accounts; invoice due date for cards. */
    reportDate: date({ mode: "string" }).notNull(),
    description: text().notNull().default(""),
    notes: text(),
    categoryId: uuid(),
    accountId: uuid(),
    creditCardId: uuid(),
    status: transactionStatus().notNull().default("paid"),
    transferGroupId: uuid(),
    invoiceId: uuid(),
    installmentGroupId: uuid(),
    installmentNumber: smallint(),
    installmentTotal: smallint(),
    recurringRuleId: uuid(),
    tags: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("transaction_user_id_id").on(t.userId, t.id),
    index("transaction_user_date_idx").on(t.userId, t.date.desc(), t.id.desc()),
    index("transaction_user_report_date_idx").on(t.userId, t.reportDate),
    index("transaction_user_category_idx").on(t.userId, t.categoryId),
    index("transaction_user_account_idx").on(t.userId, t.accountId),
    index("transaction_user_transfer_idx").on(t.userId, t.transferGroupId),
    index("transaction_user_invoice_idx").on(t.userId, t.invoiceId),
    index("transaction_user_installment_idx").on(t.userId, t.installmentGroupId),
    // Idempotency of the recurrences cron (spec 6.4): one occurrence per rule and date.
    uniqueIndex("transaction_recurring_rule_date").on(t.recurringRuleId, t.date),
    foreignKey({
      name: "transaction_category_fk",
      columns: [t.userId, t.categoryId],
      foreignColumns: [category.userId, category.id],
    }),
    foreignKey({
      name: "transaction_account_fk",
      columns: [t.userId, t.accountId],
      foreignColumns: [financialAccount.userId, financialAccount.id],
    }),
    foreignKey({
      name: "transaction_credit_card_fk",
      columns: [t.userId, t.creditCardId],
      foreignColumns: [creditCard.userId, creditCard.id],
    }),
    foreignKey({
      name: "transaction_recurring_rule_fk",
      columns: [t.userId, t.recurringRuleId],
      foreignColumns: [recurringRule.userId, recurringRule.id],
    }),
    foreignKey({
      name: "transaction_invoice_fk",
      columns: [t.userId, t.creditCardId, t.invoiceId],
      foreignColumns: [cardInvoice.userId, cardInvoice.creditCardId, cardInvoice.id],
    }),
    check("transaction_amount_positive", sql`${t.amountCents} > 0`),
    check("transaction_card_invoice", sql`(${t.creditCardId} IS NULL) = (${t.invoiceId} IS NULL)`),
    check(
      "transaction_installments",
      sql`(${t.installmentGroupId} IS NULL AND ${t.installmentNumber} IS NULL AND ${t.installmentTotal} IS NULL) OR (${t.installmentGroupId} IS NOT NULL AND ${t.installmentTotal} BETWEEN 2 AND 48 AND ${t.installmentNumber} BETWEEN 1 AND ${t.installmentTotal})`,
    ),
    check("transaction_one_source", sql`num_nonnulls(${t.accountId}, ${t.creditCardId}) = 1`),
    check("transaction_category_rule", sql`(${t.type} = 'transfer') = (${t.categoryId} IS NULL)`),
    check(
      "transaction_direction_rule",
      sql`(${t.type} = 'expense' AND ${t.direction} = 'out') OR (${t.type} = 'income' AND ${t.direction} = 'in') OR (${t.type} = 'transfer' AND ${t.transferGroupId} IS NOT NULL)`,
    ),
  ],
)

/**
 * Submissions already saved, for idempotency: the app sends every new transaction with an id made
 * on the device, written here in the same database transaction. Sending it again (no answer
 * because the connection dropped, an entry waiting offline) then creates nothing. Technical only:
 * no financial data; old rows are purged by the daily cron.
 */
export const clientRequest = pgTable(
  "client_request",
  {
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    clientId: uuid().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ name: "client_request_pk", columns: [t.userId, t.clientId] })],
)
