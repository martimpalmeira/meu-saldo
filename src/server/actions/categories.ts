"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import {
  categorySchema,
  idSchema,
  mergeCategoriesSchema,
  reorderSchema,
} from "@/lib/validators/finance"
import {
  createCategory,
  deleteCategory,
  mergeCategories,
  reorderCategories,
  setCategoryArchived,
  updateCategory,
} from "@/server/data/categories"
import { runAction } from "./_context"

function refresh() {
  revalidatePath("/categorias")
}

export async function createCategoryAction(input: unknown) {
  const result = await runAction(categorySchema, input, async (userId, values) => {
    const row = await createCategory(userId, values)
    return { id: row.id }
  })
  if (result.ok) refresh()
  return result
}

export async function updateCategoryAction(input: unknown) {
  const result = await runAction(
    z.object({ id: idSchema, values: categorySchema }),
    input,
    async (userId, { id, values }) => {
      await updateCategory(userId, id, values)
    },
  )
  if (result.ok) refresh()
  return result
}

export async function reorderCategoriesAction(input: unknown) {
  const result = await runAction(reorderSchema, input, (userId, { ids }) =>
    reorderCategories(userId, ids),
  )
  if (result.ok) refresh()
  return result
}

export async function setCategoryArchivedAction(input: unknown) {
  const result = await runAction(
    z.object({ id: idSchema, archived: z.boolean() }),
    input,
    (userId, { id, archived }) => setCategoryArchived(userId, id, archived),
  )
  if (result.ok) refresh()
  return result
}

export async function mergeCategoriesAction(input: unknown) {
  const result = await runAction(mergeCategoriesSchema, input, (userId, { sourceId, targetId }) =>
    mergeCategories(userId, sourceId, targetId),
  )
  if (result.ok) refresh()
  return result
}

export async function deleteCategoryAction(input: unknown) {
  const result = await runAction(
    z.object({ id: idSchema, moveToId: idSchema.nullish() }),
    input,
    (userId, { id, moveToId }) => deleteCategory(userId, id, moveToId ?? null),
  )
  if (result.ok) refresh()
  return result
}
