/**
 * Category palette (spec 3): 12 themed colors stored as keys 1-12. Class names are listed
 * statically so Tailwind generates them.
 */
export const COLOR_KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const
export type ColorKey = (typeof COLOR_KEYS)[number]

export const COLORS: Record<ColorKey, { name: string; bg: string; text: string; soft: string }> = {
  1: { name: "Azul", bg: "bg-cat-1", text: "text-cat-1", soft: "bg-cat-1/12" },
  2: { name: "Violeta", bg: "bg-cat-2", text: "text-cat-2", soft: "bg-cat-2/12" },
  3: { name: "Magenta", bg: "bg-cat-3", text: "text-cat-3", soft: "bg-cat-3/12" },
  4: { name: "Rosa", bg: "bg-cat-4", text: "text-cat-4", soft: "bg-cat-4/12" },
  5: { name: "Vermelho", bg: "bg-cat-5", text: "text-cat-5", soft: "bg-cat-5/12" },
  6: { name: "Laranja", bg: "bg-cat-6", text: "text-cat-6", soft: "bg-cat-6/12" },
  7: { name: "Mostarda", bg: "bg-cat-7", text: "text-cat-7", soft: "bg-cat-7/12" },
  8: { name: "Oliva", bg: "bg-cat-8", text: "text-cat-8", soft: "bg-cat-8/12" },
  9: { name: "Verde", bg: "bg-cat-9", text: "text-cat-9", soft: "bg-cat-9/12" },
  10: { name: "Verde-água", bg: "bg-cat-10", text: "text-cat-10", soft: "bg-cat-10/12" },
  11: { name: "Ciano", bg: "bg-cat-11", text: "text-cat-11", soft: "bg-cat-11/12" },
  12: { name: "Cinza", bg: "bg-cat-12", text: "text-cat-12", soft: "bg-cat-12/12" },
}

export function colorOf(key: number) {
  return COLORS[(COLOR_KEYS.includes(key as ColorKey) ? key : 12) as ColorKey]
}
