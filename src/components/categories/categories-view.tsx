"use client"

import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  CornerDownRight,
  EllipsisVertical,
  GitMerge,
  Pencil,
  Plus,
  Tags,
  Trash2,
} from "lucide-react"
import { useMemo, useState, useTransition } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { EmptyState } from "@/components/shared/empty-state"
import { IconChip } from "@/components/shared/icon-chip"
import { ResponsiveDialog } from "@/components/shared/responsive-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { asIconKey } from "@/lib/catalog/icons"
import { BUDGET_GROUPS } from "@/lib/catalog/labels"
import { callAction } from "@/lib/offline/call-action"
import {
  createCategoryAction,
  deleteCategoryAction,
  mergeCategoriesAction,
  reorderCategoriesAction,
  setCategoryArchivedAction,
  updateCategoryAction,
} from "@/server/actions/categories"
import type { ActionResult } from "@/server/actions/result"
import type { CategoryRow } from "@/server/data/categories"
import { CategoryForm, type CategoryFormValues } from "./category-form"

type Kind = "expense" | "income"
type Node = CategoryRow & { children: CategoryRow[] }

type FormDialog =
  | { mode: "create"; kind: Kind; parentId: string | null }
  | { mode: "edit"; category: CategoryRow }
  | null

function buildTree(categories: CategoryRow[], kind: Kind) {
  const ofKind = categories.filter((c) => c.kind === kind)
  const active = ofKind.filter((c) => !c.archivedAt)
  const roots: Node[] = active
    .filter((c) => !c.parentId)
    .map((c) => ({ ...c, children: active.filter((s) => s.parentId === c.id) }))
  const archived = ofKind.filter((c) => c.archivedAt)
  return { roots, archived }
}

function moveId(ids: string[], index: number, delta: -1 | 1) {
  const next = [...ids]
  const target = index + delta
  if (target < 0 || target >= next.length) return null
  ;[next[index], next[target]] = [next[target]!, next[index]!]
  return next
}

async function notify<T>(promise: Promise<ActionResult<T>>, success: string) {
  const result = await callAction(promise)
  if (result.ok) toast.success(success)
  else toast.error(result.error)
}

function CategoryRowItem({
  category,
  siblings,
  index,
  isChild,
  onEdit,
  onAddChild,
  onMerge,
  onDelete,
}: {
  category: CategoryRow | Node
  siblings: string[]
  index: number
  isChild: boolean
  onEdit: () => void
  onAddChild?: () => void
  onMerge: () => void
  onDelete: () => void
}) {
  const [pending, startTransition] = useTransition()
  const reorder = (delta: -1 | 1) => {
    const ids = moveId(siblings, index, delta)
    if (!ids) return
    startTransition(async () => {
      const result = await callAction(reorderCategoriesAction({ ids }))
      if (!result.ok) toast.error(result.error)
    })
  }
  const childCount = "children" in category ? category.children.length : 0

  return (
    <div
      className={
        isChild ? "flex items-center gap-3 py-2 pl-4 sm:pl-12" : "flex items-center gap-3 py-3"
      }
    >
      {isChild ? (
        <CornerDownRight
          aria-hidden
          className="hidden size-4 shrink-0 text-muted-foreground sm:block"
        />
      ) : null}
      <IconChip icon={category.icon} color={category.color} size={isChild ? "sm" : "md"} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{category.name}</p>
        {!isChild ? (
          <p className="text-sm text-muted-foreground">
            {category.budgetGroup ? BUDGET_GROUPS[category.budgetGroup].label : "Receita"}
            {childCount > 0
              ? ` · ${childCount} ${childCount === 1 ? "subcategoria" : "subcategorias"}`
              : ""}
          </p>
        ) : null}
      </div>
      <div className="flex items-center">
        <Button
          variant="ghost"
          size="icon"
          disabled={pending || index === 0}
          onClick={() => reorder(-1)}
          aria-label={`Mover ${category.name} para cima`}
          className="hidden sm:inline-flex"
        >
          <ArrowUp aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          disabled={pending || index === siblings.length - 1}
          onClick={() => reorder(1)}
          aria-label={`Mover ${category.name} para baixo`}
          className="hidden sm:inline-flex"
        >
          <ArrowDown aria-hidden />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Ações da categoria ${category.name}`}>
              <EllipsisVertical aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil aria-hidden />
              Editar
            </DropdownMenuItem>
            {onAddChild ? (
              <DropdownMenuItem onSelect={onAddChild}>
                <Plus aria-hidden />
                Nova subcategoria
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              className="sm:hidden"
              disabled={index === 0}
              onSelect={() => reorder(-1)}
            >
              <ArrowUp aria-hidden />
              Mover para cima
            </DropdownMenuItem>
            <DropdownMenuItem
              className="sm:hidden"
              disabled={index === siblings.length - 1}
              onSelect={() => reorder(1)}
            >
              <ArrowDown aria-hidden />
              Mover para baixo
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onMerge}>
              <GitMerge aria-hidden />
              Mesclar com outra
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                notify(
                  setCategoryArchivedAction({ id: category.id, archived: true }),
                  "Categoria arquivada. Você pode restaurar quando quiser.",
                )
              }
            >
              <Archive aria-hidden />
              Arquivar
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 aria-hidden />
              Excluir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}

function toFormValues(c: CategoryRow): CategoryFormValues {
  return {
    name: c.name,
    kind: c.kind,
    icon: asIconKey(c.icon),
    color: c.color,
    parentId: c.parentId,
    budgetGroup: c.budgetGroup,
  }
}

export function CategoriesView({
  categories,
  usage,
}: {
  categories: CategoryRow[]
  /** Live transactions per category id. */
  usage: Record<string, number>
}) {
  const [kind, setKind] = useState<Kind>("expense")
  const [formDialog, setFormDialog] = useState<FormDialog>(null)
  const [merging, setMerging] = useState<CategoryRow | null>(null)
  const [mergeTarget, setMergeTarget] = useState<string>("")
  const [deleting, setDeleting] = useState<CategoryRow | null>(null)
  const [moveTo, setMoveTo] = useState("")
  const trees = useMemo(
    () => ({ expense: buildTree(categories, "expense"), income: buildTree(categories, "income") }),
    [categories],
  )
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  const formKind: Kind =
    formDialog?.mode === "edit" ? formDialog.category.kind : (formDialog?.kind ?? kind)
  const editingId = formDialog?.mode === "edit" ? formDialog.category.id : null
  const editingHasChildren =
    editingId !== null && categories.some((c) => c.parentId === editingId && !c.archivedAt)
  const parentOptions = editingHasChildren
    ? []
    : trees[formKind].roots
        .filter((r) => r.id !== editingId)
        .map((r) => ({ id: r.id, name: r.name }))

  const mergeOptions = merging
    ? categories.filter(
        (c) =>
          c.kind === merging.kind &&
          !c.archivedAt &&
          c.id !== merging.id &&
          c.parentId !== merging.id,
      )
    : []

  const deletingChildren = deleting ? categories.filter((c) => c.parentId === deleting.id) : []
  const deletingIds = deleting ? [deleting.id, ...deletingChildren.map((c) => c.id)] : []
  const deletingUsage = deletingIds.reduce((sum, id) => sum + (usage[id] ?? 0), 0)
  const moveOptions = deleting
    ? categories.filter(
        (c) => c.kind === deleting.kind && !c.archivedAt && !deletingIds.includes(c.id),
      )
    : []

  return (
    <>
      <Tabs value={kind} onValueChange={(v) => setKind(v as Kind)} className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="expense">Despesas</TabsTrigger>
            <TabsTrigger value="income">Receitas</TabsTrigger>
          </TabsList>
          <Button onClick={() => setFormDialog({ mode: "create", kind, parentId: null })}>
            <Plus aria-hidden data-icon="inline-start" />
            Nova categoria
          </Button>
        </div>

        {(["expense", "income"] as const).map((k) => {
          const { roots, archived } = trees[k]
          const rootIds = roots.map((r) => r.id)
          return (
            <TabsContent key={k} value={k} className="space-y-4">
              {roots.length === 0 ? (
                <EmptyState
                  icon={Tags}
                  title="Nenhuma categoria aqui"
                  description="Crie categorias para organizar seus lançamentos do seu jeito."
                />
              ) : (
                <Card className="gap-0 divide-y px-4 py-1">
                  {roots.map((root, i) => {
                    const childIds = root.children.map((c) => c.id)
                    return (
                      <div key={root.id}>
                        <CategoryRowItem
                          category={root}
                          siblings={rootIds}
                          index={i}
                          isChild={false}
                          onEdit={() => setFormDialog({ mode: "edit", category: root })}
                          onAddChild={() =>
                            setFormDialog({ mode: "create", kind: k, parentId: root.id })
                          }
                          onMerge={() => {
                            setMergeTarget("")
                            setMerging(root)
                          }}
                          onDelete={() => {
                            setMoveTo("")
                            setDeleting(root)
                          }}
                        />
                        {root.children.length > 0 ? (
                          <div className="pb-2">
                            {root.children.map((child, j) => (
                              <CategoryRowItem
                                key={child.id}
                                category={child}
                                siblings={childIds}
                                index={j}
                                isChild
                                onEdit={() => setFormDialog({ mode: "edit", category: child })}
                                onMerge={() => {
                                  setMergeTarget("")
                                  setMerging(child)
                                }}
                                onDelete={() => {
                                  setMoveTo("")
                                  setDeleting(child)
                                }}
                              />
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </Card>
              )}

              {archived.length > 0 ? (
                <details className="rounded-xl border bg-card px-4 py-3">
                  <summary className="cursor-pointer text-sm font-medium text-muted-foreground">
                    Categorias arquivadas ({archived.length})
                  </summary>
                  <ul className="mt-2 divide-y">
                    {archived.map((c) => (
                      <li key={c.id} className="flex items-center gap-3 py-2">
                        <IconChip icon={c.icon} color={c.color} size="sm" />
                        <span className="min-w-0 flex-1 truncate">
                          {c.name}
                          {c.parentId && byId.get(c.parentId) ? (
                            <span className="text-muted-foreground">
                              {" "}
                              · em {byId.get(c.parentId)!.name}
                            </span>
                          ) : null}
                        </span>
                        <Badge variant="secondary" className="hidden font-normal sm:inline-flex">
                          Arquivada
                        </Badge>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            notify(
                              setCategoryArchivedAction({ id: c.id, archived: false }),
                              "Categoria restaurada.",
                            )
                          }
                        >
                          <ArchiveRestore aria-hidden data-icon="inline-start" />
                          Restaurar
                        </Button>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </TabsContent>
          )
        })}
      </Tabs>

      <ResponsiveDialog
        open={formDialog !== null}
        onOpenChange={(open) => (open ? null : setFormDialog(null))}
        title={
          formDialog?.mode === "edit"
            ? "Editar categoria"
            : formDialog?.parentId
              ? `Nova subcategoria em ${byId.get(formDialog.parentId)?.name ?? ""}`
              : formKind === "expense"
                ? "Nova categoria de despesa"
                : "Nova categoria de receita"
        }
      >
        {formDialog ? (
          <CategoryForm
            key={formDialog.mode === "edit" ? formDialog.category.id : `new-${formDialog.parentId}`}
            parents={parentOptions}
            submitLabel={formDialog.mode === "edit" ? "Salvar" : "Criar categoria"}
            defaultValues={
              formDialog.mode === "edit"
                ? toFormValues(formDialog.category)
                : (() => {
                    const parent = formDialog.parentId ? byId.get(formDialog.parentId) : undefined
                    return {
                      name: "",
                      kind: formDialog.kind,
                      icon: parent ? asIconKey(parent.icon) : "tag",
                      color: parent?.color ?? 1,
                      parentId: formDialog.parentId,
                      budgetGroup:
                        formDialog.kind === "expense" ? (parent?.budgetGroup ?? "lifestyle") : null,
                    }
                  })()
            }
            onSubmit={(values) =>
              formDialog.mode === "edit"
                ? updateCategoryAction({ id: formDialog.category.id, values })
                : createCategoryAction(values)
            }
            onDone={() => {
              toast.success(
                formDialog.mode === "edit" ? "Categoria atualizada." : "Categoria criada!",
              )
              setFormDialog(null)
            }}
          />
        ) : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={merging !== null}
        onOpenChange={(open) => (open ? null : setMerging(null))}
        title={`Mesclar “${merging?.name ?? ""}”`}
        description="Tudo o que está nesta categoria passa para a categoria escolhida, e esta deixa de existir."
        confirmLabel="Mesclar"
        destructive={false}
        onConfirm={async () => {
          if (!merging) return
          if (!mergeTarget) return "Escolha para qual categoria levar os itens."
          const result = await callAction(
            mergeCategoriesAction({
              sourceId: merging.id,
              targetId: mergeTarget,
            }),
          )
          if (!result.ok) return result.error
          toast.success("Categorias mescladas.")
        }}
      >
        <Field>
          <FieldLabel htmlFor="merge-target">Juntar com</FieldLabel>
          <Select value={mergeTarget} onValueChange={setMergeTarget}>
            <SelectTrigger id="merge-target" className="w-full">
              <SelectValue placeholder="Escolha uma categoria" />
            </SelectTrigger>
            <SelectContent>
              {mergeOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.parentId ? `${byId.get(c.parentId)?.name ?? ""} › ${c.name}` : c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </ConfirmDialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => (open ? null : setDeleting(null))}
        title={`Excluir “${deleting?.name ?? ""}”?`}
        description={
          deletingChildren.length > 0
            ? `As ${deletingChildren.length} subcategorias dela também serão excluídas. Se quiser guardar, use Arquivar ou Mesclar.`
            : "A categoria será apagada de vez. Se quiser guardar, use Arquivar."
        }
        confirmLabel="Excluir"
        onConfirm={async () => {
          if (!deleting) return
          if (deletingUsage > 0 && !moveTo) return "Escolha para onde levar os lançamentos."
          const result = await callAction(
            deleteCategoryAction({
              id: deleting.id,
              moveToId: deletingUsage > 0 ? moveTo : null,
            }),
          )
          if (!result.ok) return result.error
          toast.success("Categoria excluída.")
        }}
      >
        {deletingUsage > 0 ? (
          <Field>
            <FieldLabel htmlFor="delete-move-to">
              {deletingUsage === 1
                ? "O lançamento dela vai para"
                : `Os ${deletingUsage} lançamentos dela vão para`}
            </FieldLabel>
            <Select value={moveTo} onValueChange={setMoveTo}>
              <SelectTrigger id="delete-move-to" className="w-full">
                <SelectValue placeholder="Escolha uma categoria" />
              </SelectTrigger>
              <SelectContent>
                {moveOptions.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.parentId ? `${byId.get(c.parentId)?.name ?? ""} › ${c.name}` : c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
      </ConfirmDialog>
    </>
  )
}
