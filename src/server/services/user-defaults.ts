import "server-only"

import { v7 as uuidv7 } from "uuid"
import {
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_INCOME_CATEGORIES,
  type DefaultCategory,
} from "@/lib/catalog/default-categories"
import { db } from "@/server/db"
import { category, userPreferences } from "@/server/db/schema"

type NewCategory = typeof category.$inferInsert

function buildRows(userId: string, kind: "expense" | "income", defaults: DefaultCategory[]) {
  const parents: NewCategory[] = []
  const children: NewCategory[] = []
  defaults.forEach((def, i) => {
    const parentId = uuidv7()
    const group = kind === "expense" ? (def.budgetGroup ?? "lifestyle") : null
    parents.push({
      id: parentId,
      userId,
      name: def.name,
      kind,
      icon: def.icon,
      color: def.color,
      budgetGroup: group,
      sortOrder: i,
    })
    def.children?.forEach((child, j) => {
      children.push({
        id: uuidv7(),
        userId,
        name: child.name,
        kind,
        icon: child.icon,
        color: def.color,
        parentId,
        budgetGroup: kind === "expense" ? (child.budgetGroup ?? group) : null,
        sortOrder: j,
      })
    })
  })
  return { parents, children }
}

/**
 * Creates the preferences row and the default categories (spec 6.7) exactly once per user.
 * Safe to call many times and concurrently: the preferences insert is the lock.
 * Returns true when it created the defaults now.
 */
export async function ensureUserDefaults(userId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const created = await tx
      .insert(userPreferences)
      .values({ userId })
      .onConflictDoNothing()
      .returning({ userId: userPreferences.userId })
    if (created.length === 0) return false

    const expense = buildRows(userId, "expense", DEFAULT_EXPENSE_CATEGORIES)
    const income = buildRows(userId, "income", DEFAULT_INCOME_CATEGORIES)
    await tx.insert(category).values([...expense.parents, ...income.parents])
    await tx.insert(category).values([...expense.children, ...income.children])
    return true
  })
}
