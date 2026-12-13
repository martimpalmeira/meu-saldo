import "server-only"

import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm"
import type { z } from "zod"
import type { categorySchema } from "@/lib/validators/finance"
import { db } from "@/server/db"
import { category, recurringRule, transaction } from "@/server/db/schema"
import type { CategoryKind } from "@/server/db/schema/finance"
import { NotFoundError, UserFacingError } from "@/server/errors"
import { moveBudgets } from "./budgets"

export type CategoryValues = z.output<typeof categorySchema>
export type CategoryRow = typeof category.$inferSelect
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/*
 * Rules (spec 6.7): one level of subcategories, a subcategory has the parent's kind,
 * names are unique (case-insensitive) among active siblings. All queries filter by userId.
 */

export async function listCategories(
  userId: string,
  opts: { kind?: CategoryKind; includeArchived?: boolean } = {},
) {
  return db
    .select()
    .from(category)
    .where(
      and(
        eq(category.userId, userId),
        opts.kind ? eq(category.kind, opts.kind) : undefined,
        opts.includeArchived ? undefined : isNull(category.archivedAt),
      ),
    )
    .orderBy(asc(category.sortOrder), asc(category.createdAt))
}

export async function getCategory(userId: string, id: string, tx: Tx | typeof db = db) {
  const [row] = await tx
    .select()
    .from(category)
    .where(and(eq(category.userId, userId), eq(category.id, id)))
  return row ?? null
}

async function requireCategory(userId: string, id: string, tx: Tx | typeof db = db) {
  const row = await getCategory(userId, id, tx)
  if (!row) throw new NotFoundError("Não encontramos essa categoria.")
  return row
}

async function assertValidParent(
  userId: string,
  parentId: string,
  kind: CategoryKind,
  tx: Tx | typeof db,
) {
  const parent = await getCategory(userId, parentId, tx)
  if (!parent || parent.archivedAt)
    throw new NotFoundError("Escolha uma categoria principal válida.")
  if (parent.parentId) {
    throw new UserFacingError(
      "Subcategorias não podem ter subcategorias. Escolha uma categoria principal.",
    )
  }
  if (parent.kind !== kind) {
    throw new UserFacingError(
      "A subcategoria precisa ser do mesmo tipo (despesa ou receita) da principal.",
    )
  }
  return parent
}

async function assertUniqueName(
  userId: string,
  values: { name: string; kind: CategoryKind; parentId: string | null },
  tx: Tx | typeof db,
  exceptId?: string,
) {
  const [dup] = await tx
    .select({ id: category.id })
    .from(category)
    .where(
      and(
        eq(category.userId, userId),
        eq(category.kind, values.kind),
        values.parentId ? eq(category.parentId, values.parentId) : isNull(category.parentId),
        isNull(category.archivedAt),
        sql`lower(${category.name}) = lower(${values.name})`,
        exceptId ? ne(category.id, exceptId) : undefined,
      ),
    )
    .limit(1)
  if (dup) throw new UserFacingError(`Você já tem uma categoria chamada “${values.name}” aqui.`)
}

function nextSortOrder(userId: string, kind: CategoryKind, parentId: string | null) {
  return sql`(SELECT COALESCE(MAX(${category.sortOrder}) + 1, 0) FROM ${category}
    WHERE ${category.userId} = ${userId} AND ${category.kind} = ${kind}
    AND ${parentId ? sql`${category.parentId} = ${parentId}` : sql`${category.parentId} IS NULL`})`
}

export async function createCategory(userId: string, values: CategoryValues) {
  return db.transaction(async (tx) => {
    if (values.parentId) await assertValidParent(userId, values.parentId, values.kind, tx)
    await assertUniqueName(userId, values, tx)
    const [row] = await tx
      .insert(category)
      .values({
        ...values,
        userId,
        budgetGroup: values.kind === "expense" ? (values.budgetGroup ?? "lifestyle") : null,
        sortOrder: nextSortOrder(userId, values.kind, values.parentId),
      })
      .returning()
    return row!
  })
}

/** Updates name, icon, color, group and parent. The kind (expense/income) never changes. */
export async function updateCategory(userId: string, id: string, values: CategoryValues) {
  return db.transaction(async (tx) => {
    const current = await requireCategory(userId, id, tx)
    if (values.kind !== current.kind) {
      throw new UserFacingError(
        "Não dá para trocar uma categoria de despesa para receita (ou o contrário).",
      )
    }
    if (values.parentId) {
      if (values.parentId === id)
        throw new UserFacingError("Uma categoria não pode ficar dentro dela mesma.")
      await assertValidParent(userId, values.parentId, current.kind, tx)
      const [child] = await tx
        .select({ id: category.id })
        .from(category)
        .where(and(eq(category.userId, userId), eq(category.parentId, id)))
        .limit(1)
      if (child) {
        throw new UserFacingError(
          "Esta categoria tem subcategorias, então não pode virar subcategoria.",
        )
      }
    }
    await assertUniqueName(userId, { ...values, kind: current.kind }, tx, id)

    const parentChanged = (values.parentId ?? null) !== (current.parentId ?? null)
    const [row] = await tx
      .update(category)
      .set({
        name: values.name,
        icon: values.icon,
        color: values.color,
        parentId: values.parentId,
        budgetGroup: current.kind === "expense" ? (values.budgetGroup ?? "lifestyle") : null,
        ...(parentChanged
          ? { sortOrder: nextSortOrder(userId, current.kind, values.parentId) }
          : {}),
      })
      .where(and(eq(category.userId, userId), eq(category.id, id)))
      .returning()
    // Budgets are per top-level category: a category that became a subcategory hands its
    // budgets to the new parent.
    if (values.parentId && !current.parentId) await moveBudgets(tx, userId, [id], values.parentId)
    return row!
  })
}

/** Sets the order of sibling categories (same kind and same parent) to the given sequence. */
export async function reorderCategories(userId: string, ids: string[]) {
  const unique = [...new Set(ids)]
  if (unique.length !== ids.length) throw new UserFacingError("Lista de ordenação inválida.")
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: category.id, kind: category.kind, parentId: category.parentId })
      .from(category)
      .where(and(eq(category.userId, userId), inArray(category.id, ids)))
    if (rows.length !== ids.length)
      throw new NotFoundError("Não encontramos alguma dessas categorias.")
    const first = rows[0]!
    if (rows.some((r) => r.kind !== first.kind || r.parentId !== first.parentId)) {
      throw new UserFacingError("Só dá para reordenar categorias do mesmo grupo.")
    }
    const cases = sql.join(
      ids.map((id, i) => sql`WHEN ${category.id} = ${id} THEN ${i}::integer`),
      sql` `,
    )
    await tx
      .update(category)
      .set({ sortOrder: sql`CASE ${cases} END` })
      .where(and(eq(category.userId, userId), inArray(category.id, ids)))
  })
}

/** Archiving a main category also archives its subcategories; restoring brings them back. */
export async function setCategoryArchived(userId: string, id: string, archived: boolean) {
  await db.transaction(async (tx) => {
    const current = await requireCategory(userId, id, tx)
    if (!archived) {
      if (current.parentId) {
        const parent = await getCategory(userId, current.parentId, tx)
        if (parent?.archivedAt) {
          throw new UserFacingError(`Restaure antes a categoria principal “${parent.name}”.`)
        }
      }
      await assertUniqueName(userId, current, tx, id)
    }
    const archivedAt = archived ? new Date() : null
    await tx
      .update(category)
      .set({ archivedAt })
      .where(
        and(
          eq(category.userId, userId),
          or(eq(category.id, id), current.parentId ? undefined : eq(category.parentId, id)),
        ),
      )
  })
}

/**
 * Moves everything that points to `fromIds` over to `toId`, inside the merge/delete transaction:
 * transactions, including deleted-but-restorable ones, recurring rules and budgets (added to
 * the target's top-level category).
 */
async function reassignCategoryReferences(tx: Tx, userId: string, fromIds: string[], toId: string) {
  if (fromIds.length === 0) return
  await tx
    .update(transaction)
    .set({ categoryId: toId })
    .where(and(eq(transaction.userId, userId), inArray(transaction.categoryId, fromIds)))
  await tx
    .update(recurringRule)
    .set({ categoryId: toId })
    .where(and(eq(recurringRule.userId, userId), inArray(recurringRule.categoryId, fromIds)))
  await moveBudgets(tx, userId, fromIds, toId)
}

/**
 * Merges `sourceId` into `targetId` (spec 6.7): references move to the target, subcategories of
 * the source move under the target (or merge with a same-named one there), then the source is
 * deleted.
 */
export async function mergeCategories(userId: string, sourceId: string, targetId: string) {
  await db.transaction(async (tx) => {
    const source = await requireCategory(userId, sourceId, tx)
    const target = await requireCategory(userId, targetId, tx)
    if (source.kind !== target.kind) {
      throw new UserFacingError(
        "Só dá para mesclar categorias do mesmo tipo (despesa com despesa).",
      )
    }
    if (target.archivedAt)
      throw new UserFacingError("Escolha uma categoria ativa para receber os itens.")
    if (target.parentId === sourceId) {
      throw new UserFacingError(
        "Não dá para mesclar uma categoria dentro de uma subcategoria dela.",
      )
    }

    const children = await tx
      .select()
      .from(category)
      .where(and(eq(category.userId, userId), eq(category.parentId, sourceId)))

    if (children.length > 0) {
      if (target.parentId) {
        // Target is a subcategory: everything collapses into it.
        await reassignCategoryReferences(
          tx,
          userId,
          children.map((c) => c.id),
          targetId,
        )
        await tx
          .delete(category)
          .where(and(eq(category.userId, userId), eq(category.parentId, sourceId)))
      } else {
        const targetChildren = await tx
          .select({ id: category.id, name: category.name })
          .from(category)
          .where(and(eq(category.userId, userId), eq(category.parentId, targetId)))
        const byName = new Map(targetChildren.map((c) => [c.name.toLocaleLowerCase("pt-BR"), c.id]))
        for (const child of children) {
          const twin = byName.get(child.name.toLocaleLowerCase("pt-BR"))
          if (twin) {
            await reassignCategoryReferences(tx, userId, [child.id], twin)
            await tx
              .delete(category)
              .where(and(eq(category.userId, userId), eq(category.id, child.id)))
          } else {
            await tx
              .update(category)
              .set({ parentId: targetId, sortOrder: nextSortOrder(userId, target.kind, targetId) })
              .where(and(eq(category.userId, userId), eq(category.id, child.id)))
          }
        }
      }
    }

    await reassignCategoryReferences(tx, userId, [sourceId], targetId)
    await tx.delete(category).where(and(eq(category.userId, userId), eq(category.id, sourceId)))
  })
}

/**
 * Deletes a category and its subcategories (spec 6.7). If any of them has transactions, the
 * user must choose `moveToId`, a category of the same kind outside the deleted ones, and the
 * transactions move there. Without live transactions, restorable deleted ones are purged.
 */
export async function deleteCategory(userId: string, id: string, moveToId: string | null = null) {
  await db.transaction(async (tx) => {
    const current = await requireCategory(userId, id, tx)
    const children = await tx
      .select({ id: category.id })
      .from(category)
      .where(and(eq(category.userId, userId), eq(category.parentId, id)))
    const ids = [id, ...children.map((c) => c.id)]

    if (moveToId) {
      if (ids.includes(moveToId)) {
        throw new UserFacingError("Escolha uma categoria que não vai ser excluída.")
      }
      const target = await requireCategory(userId, moveToId, tx)
      if (target.kind !== current.kind) {
        throw new UserFacingError("Escolha uma categoria do mesmo tipo (despesa ou receita).")
      }
      if (target.archivedAt) throw new UserFacingError("Escolha uma categoria ativa.")
      await reassignCategoryReferences(tx, userId, ids, moveToId)
    } else {
      const [used] = await tx
        .select({ id: transaction.id })
        .from(transaction)
        .where(
          and(
            eq(transaction.userId, userId),
            inArray(transaction.categoryId, ids),
            isNull(transaction.deletedAt),
          ),
        )
        .limit(1)
      const [rule] = await tx
        .select({ id: recurringRule.id })
        .from(recurringRule)
        .where(and(eq(recurringRule.userId, userId), inArray(recurringRule.categoryId, ids)))
        .limit(1)
      if (used || rule) {
        throw new UserFacingError(
          "Essa categoria tem lançamentos. Escolha para qual categoria eles vão.",
        )
      }
      await tx
        .delete(transaction)
        .where(and(eq(transaction.userId, userId), inArray(transaction.categoryId, ids)))
    }

    await tx.delete(category).where(and(eq(category.userId, userId), eq(category.id, id)))
  })
}

/** Archives every active category whose id is in `ids` (onboarding step "review categories"). */
export async function archiveCategories(userId: string, ids: string[]) {
  if (ids.length === 0) return
  const now = new Date()
  await db
    .update(category)
    .set({ archivedAt: now })
    .where(
      and(
        eq(category.userId, userId),
        or(inArray(category.id, ids), inArray(category.parentId, ids)),
        isNull(category.archivedAt),
      ),
    )
}
