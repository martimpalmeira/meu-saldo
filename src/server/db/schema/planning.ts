import { sql } from "drizzle-orm"
import {
  bigint,
  check,
  date,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"
import { createdAt, id, updatedAt } from "./_helpers"
import { user } from "./auth"
import { category, financialAccount } from "./finance"

/*
 * Planning (spec 5 / 6.5 / 6.6): monthly budgets per category and savings goals. Same rules as
 * the finance tables: userId everywhere and composite foreign keys between a user's own rows.
 */

/**
 * Monthly budget of a top-level expense category (its subcategories count towards it). One
 * per (userId, categoryId, month).
 */
export const budget = pgTable(
  "budget",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    categoryId: uuid().notNull(),
    month: varchar({ length: 7 }).notNull(),
    amountCents: bigint({ mode: "bigint" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("budget_user_id_id").on(t.userId, t.id),
    unique("budget_user_category_month").on(t.userId, t.categoryId, t.month),
    index("budget_user_month_idx").on(t.userId, t.month),
    foreignKey({
      name: "budget_category_fk",
      columns: [t.userId, t.categoryId],
      foreignColumns: [category.userId, category.id],
    }).onDelete("cascade"),
    check("budget_amount_positive", sql`${t.amountCents} > 0`),
    check("budget_month_format", sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  ],
)

export const GOAL_STATUSES = ["active", "achieved", "archived"] as const
export type GoalStatus = (typeof GOAL_STATUSES)[number]
export const goalStatus = pgEnum("goal_status", GOAL_STATUSES)

/**
 * Savings goal. Progress = sum of its contributions; the linked account only says where the
 * money is kept (contributions are not transactions).
 */
export const goal = pgTable(
  "goal",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text().notNull(),
    targetCents: bigint({ mode: "bigint" }).notNull(),
    targetDate: date({ mode: "string" }),
    icon: text().notNull(),
    color: smallint().notNull(),
    linkedAccountId: uuid(),
    status: goalStatus().notNull().default("active"),
    achievedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("goal_user_id_id").on(t.userId, t.id),
    index("goal_user_status_idx").on(t.userId, t.status),
    foreignKey({
      name: "goal_linked_account_fk",
      columns: [t.userId, t.linkedAccountId],
      foreignColumns: [financialAccount.userId, financialAccount.id],
    }),
    check("goal_target_positive", sql`${t.targetCents} > 0`),
    check("goal_color", sql`${t.color} BETWEEN 1 AND 12`),
  ],
)

/** Money put into (+) or taken out of (−) a goal. */
export const goalContribution = pgTable(
  "goal_contribution",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    goalId: uuid().notNull(),
    amountCents: bigint({ mode: "bigint" }).notNull(),
    date: date({ mode: "string" }).notNull(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("goal_contribution_user_id_id").on(t.userId, t.id),
    index("goal_contribution_user_goal_idx").on(t.userId, t.goalId, t.date),
    foreignKey({
      name: "goal_contribution_goal_fk",
      columns: [t.userId, t.goalId],
      foreignColumns: [goal.userId, goal.id],
    }).onDelete("cascade"),
    check("goal_contribution_not_zero", sql`${t.amountCents} <> 0`),
  ],
)

export const NOTIFICATION_TYPES = ["budget", "invoice_due", "goal_achieved"] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]
export const notificationType = pgEnum("notification_type", NOTIFICATION_TYPES)

/**
 * In-app notification (spec 5 / 7.11). dedupeKey makes each alert happen once, e.g.
 * "budget:80:<categoryId>:2026-12" (one per threshold, category and month).
 */
export const notification = pgTable(
  "notification",
  {
    id: id(),
    userId: uuid()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: notificationType().notNull(),
    title: text().notNull(),
    body: text().notNull(),
    link: text(),
    dedupeKey: text().notNull(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    unique("notification_user_dedupe").on(t.userId, t.dedupeKey),
    index("notification_user_created_idx").on(t.userId, t.createdAt),
    index("notification_user_unread_idx").on(t.userId, t.readAt),
  ],
)
