import { sql } from "drizzle-orm"
import {
  bigint,
  check,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core"
import { createdAt, updatedAt } from "./_helpers"
import { user } from "./auth"

export const THEMES = ["light", "dark", "system"] as const
export const themePreference = pgEnum("theme_preference", THEMES)

/** Number of onboarding steps (spec 7.2). `onboardingStep` stores the next step to show. */
export const ONBOARDING_STEPS = 6

/** One row per user (spec 5: UserPreferences). Created together with the default categories. */
export const userPreferences = pgTable(
  "user_preferences",
  {
    userId: uuid()
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    currency: text().notNull().default("BRL"),
    locale: text().notNull().default("pt-BR"),
    timezone: text().notNull().default("America/Sao_Paulo"),
    theme: themePreference().notNull().default("system"),
    /** 0 = domingo, 1 = segunda. */
    weekStartsOn: smallint().notNull().default(0),
    onboardingStep: smallint().notNull().default(0),
    onboardingCompletedAt: timestamp({ withTimezone: true }),
    /** Optional, from onboarding step 5 (50/30/20 suggestion). */
    monthlyIncomeCents: bigint({ mode: "bigint" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("user_preferences_week_starts_on", sql`${t.weekStartsOn} IN (0, 1)`),
    check("user_preferences_onboarding_step", sql`${t.onboardingStep} BETWEEN 0 AND 6`),
    check(
      "user_preferences_income_positive",
      sql`${t.monthlyIncomeCents} IS NULL OR ${t.monthlyIncomeCents} >= 0`,
    ),
  ],
)
