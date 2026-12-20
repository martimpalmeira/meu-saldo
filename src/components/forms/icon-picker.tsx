"use client"

import { Search } from "lucide-react"
import { useId, useMemo, useState } from "react"
import { Input } from "@/components/ui/input"
import { ICON_GROUPS, ICONS, type IconGroup, type IconKey } from "@/lib/catalog/icons"
import { cn } from "@/lib/utils"

/** Lists longer than this get a search box and group headings. */
const SEARCH_THRESHOLD = 30

/** Lowercase, without accents: "Açougue" matches "acougue". */
export function normalizeSearch(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
}

/**
 * Icons where every word typed starts a word of the icon's name or keywords
 * ("pet" finds "pet" and "petshop", not "competição").
 */
export function searchIcons(options: IconKey[], query: string): IconKey[] {
  const typed = normalizeSearch(query).split(/\s+/).filter(Boolean)
  if (typed.length === 0) return options
  return options.filter((key) => {
    const { label, keywords } = ICONS[key]
    const words = normalizeSearch(`${label} ${keywords}`).split(/[\s-]+/)
    return typed.every((part) => words.some((word) => word.startsWith(part)))
  })
}

/**
 * Accessible icon picker: native radio inputs (arrow keys work) styled as a grid.
 * Long lists get a search box (accent-insensitive, by name and keywords) and are shown by group.
 */
export function IconPicker({
  value,
  onChange,
  options = Object.keys(ICONS) as IconKey[],
  name = "icon",
  label = "Ícone",
}: {
  value: string
  onChange: (icon: IconKey) => void
  options?: IconKey[]
  name?: string
  label?: string
}) {
  const uid = useId()
  const [query, setQuery] = useState("")
  const searchable = options.length > SEARCH_THRESHOLD
  const visible = useMemo(() => searchIcons(options, query), [options, query])
  const selected = value in ICONS ? ICONS[value as IconKey] : null

  // While searching, results come as one flat grid; otherwise long lists are split by group.
  const sections = useMemo(() => {
    if (!searchable || query.trim()) return [{ group: null, keys: visible }]
    const byGroup = new Map<IconGroup, IconKey[]>()
    for (const key of visible) {
      const group = ICONS[key].group
      byGroup.set(group, [...(byGroup.get(group) ?? []), key])
    }
    return (Object.keys(ICON_GROUPS) as IconGroup[])
      .filter((group) => byGroup.has(group))
      .map((group) => ({ group, keys: byGroup.get(group)! }))
  }, [searchable, query, visible])

  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 flex w-full items-center justify-between gap-2 text-sm font-medium">
        <span>{label}</span>
        {selected && searchable ? (
          <span className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
            <selected.icon aria-hidden className="size-4" />
            {selected.label}
          </span>
        ) : null}
      </legend>

      {searchable ? (
        <div className="relative mb-2">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            // Enter here must not submit the surrounding form.
            onKeyDown={(event) => {
              if (event.key === "Enter") event.preventDefault()
            }}
            placeholder="Buscar ícone (ex.: mercado, pet, viagem)"
            aria-label="Buscar ícone"
            autoComplete="off"
            className="pl-9"
          />
        </div>
      ) : null}

      <div
        className={cn(
          "overflow-y-auto rounded-lg border p-2",
          searchable ? "max-h-64" : "max-h-44",
        )}
      >
        {visible.length === 0 ? (
          <p role="status" className="px-2 py-6 text-center text-sm text-muted-foreground">
            Nenhum ícone encontrado para “{query.trim()}”. Tente outra palavra.
          </p>
        ) : (
          sections.map(({ group, keys }) => (
            <div
              key={group ?? "all"}
              role={group ? "group" : undefined}
              aria-labelledby={group ? `${uid}-${group}` : undefined}
              className="not-first:mt-3"
            >
              {group ? (
                <p
                  id={`${uid}-${group}`}
                  className="mb-1.5 px-1 text-xs font-medium text-muted-foreground"
                >
                  {ICON_GROUPS[group]}
                </p>
              ) : null}
              <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-9">
                {keys.map((key) => {
                  const { icon: Icon, label: iconLabel } = ICONS[key]
                  const checked = key === value
                  return (
                    <label
                      key={key}
                      title={iconLabel}
                      className={cn(
                        "flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                        checked &&
                          "bg-primary-soft text-primary-soft-foreground ring-2 ring-primary",
                      )}
                    >
                      <input
                        type="radio"
                        name={name}
                        value={key}
                        checked={checked}
                        onChange={() => onChange(key)}
                        className="sr-only"
                        aria-label={iconLabel}
                      />
                      <Icon aria-hidden className="size-5" />
                    </label>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </fieldset>
  )
}
