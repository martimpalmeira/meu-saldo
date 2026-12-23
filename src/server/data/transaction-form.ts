import "server-only"

import { todayInTimeZone } from "@/lib/dates"
import type { OfflineFormData } from "@/lib/offline/protocol"
import { listAccounts } from "./accounts"
import { listCategories } from "./categories"
import { listCreditCards } from "./credit-cards"
import { getPreferences } from "./preferences"
import { getLastUsed, listDescriptionSuggestions } from "./transactions"

export type TransactionFormData = OfflineFormData & {
  /** Previous descriptions with their category (never kept on the device). */
  suggestions: Awaited<ReturnType<typeof listDescriptionSuggestions>>
}

/** Everything the quick-add form needs. */
export async function getTransactionFormData(userId: string): Promise<TransactionFormData> {
  const [prefs, accounts, cards, categories, suggestions, lastUsed] = await Promise.all([
    getPreferences(userId),
    listAccounts(userId, { includeArchived: true }),
    listCreditCards(userId, { includeArchived: true }),
    listCategories(userId, { includeArchived: true }),
    listDescriptionSuggestions(userId),
    getLastUsed(userId),
  ])
  return {
    today: todayInTimeZone(prefs.timezone),
    timezone: prefs.timezone,
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      icon: a.icon,
      color: a.color,
      archived: a.archivedAt !== null,
    })),
    cards: cards.map((c) => ({
      id: c.id,
      name: c.name,
      closingDay: c.closingDay,
      dueDay: c.dueDay,
      archived: c.archivedAt !== null,
    })),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      parentId: c.parentId,
      archived: c.archivedAt !== null,
    })),
    suggestions,
    lastAccountId: lastUsed.accountId,
    lastCardId: lastUsed.creditCardId,
  }
}
