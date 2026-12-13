"use client"

import { Check } from "lucide-react"
import { COLOR_KEYS, COLORS, type ColorKey } from "@/lib/catalog/colors"
import { cn } from "@/lib/utils"

/** Accessible color picker over the 12 category colors (native radios, named for screen readers). */
export function ColorPicker({
  value,
  onChange,
  name = "color",
}: {
  value: number
  onChange: (color: ColorKey) => void
  name?: string
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">Cor</legend>
      <div className="flex flex-wrap gap-2">
        {COLOR_KEYS.map((key) => {
          const checked = key === value
          return (
            <label
              key={key}
              title={COLORS[key].name}
              className={cn(
                "flex size-9 cursor-pointer items-center justify-center rounded-full text-white ring-offset-2 ring-offset-background has-focus-visible:ring-3 has-focus-visible:ring-ring/60",
                COLORS[key].bg,
                checked && "ring-2 ring-foreground",
              )}
            >
              <input
                type="radio"
                name={name}
                value={key}
                checked={checked}
                onChange={() => onChange(key)}
                className="sr-only"
                aria-label={COLORS[key].name}
              />
              {checked ? <Check aria-hidden className="size-4" /> : null}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
