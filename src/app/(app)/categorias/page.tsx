import type { Metadata } from "next"
import { CategoriesView } from "@/components/categories/categories-view"
import { PageHeader } from "@/components/shared/page-header"
import { requireSession } from "@/server/auth/session"
import { listCategories } from "@/server/data/categories"

export const metadata: Metadata = { title: "Categorias" }

export default async function CategoriasPage() {
  const { user } = await requireSession()
  const categories = await listCategories(user.id, { includeArchived: true })
  return (
    <div className="space-y-6">
      <PageHeader
        title="Categorias"
        description="Organize seus gastos e receitas do seu jeito: renomeie, mude cores, crie subcategorias."
      />
      <CategoriesView categories={categories} />
    </div>
  )
}
