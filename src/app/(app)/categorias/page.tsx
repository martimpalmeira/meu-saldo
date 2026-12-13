import type { Metadata } from "next"
import { CategoriesView } from "@/components/categories/categories-view"
import { PageHeader } from "@/components/shared/page-header"
import { requireSession } from "@/server/auth/session"
import { listCategories } from "@/server/data/categories"
import { getCategoryUsage } from "@/server/data/transactions"

export const metadata: Metadata = { title: "Categorias" }

export default async function CategoriasPage() {
  const { user } = await requireSession()
  const [categories, usage] = await Promise.all([
    listCategories(user.id, { includeArchived: true }),
    getCategoryUsage(user.id),
  ])
  return (
    <div className="space-y-6">
      <PageHeader
        title="Categorias"
        description="Organize seus gastos e receitas do seu jeito: renomeie, mude cores, crie subcategorias."
      />
      <CategoriesView categories={categories} usage={usage} />
    </div>
  )
}
