"use client"

import { ICONS, type IconKey } from "@/lib/catalog/icons"
import { cn } from "@/lib/utils"

/** Accessible icon picker: native radio inputs (arrow keys work) styled as a grid. */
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
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="grid max-h-44 grid-cols-7 gap-1.5 overflow-y-auto rounded-lg border p-2 sm:grid-cols-9">
        {options.map((key) => {
          const { icon: Icon, label: iconLabel } = ICONS[key]
          const checked = key === value
          return (
            <label
              key={key}
              title={iconLabel}
              className={cn(
                "flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                checked && "bg-primary-soft text-primary-soft-foreground ring-2 ring-primary",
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
    </fieldset>
  )
}
