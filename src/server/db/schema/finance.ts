import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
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
