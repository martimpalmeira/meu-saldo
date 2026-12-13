import type { IconKey } from "./icons"

export const ACCOUNT_TYPES = {
  checking: { label: "Conta corrente", icon: "landmark" },
  savings: { label: "Poupança", icon: "piggy" },
  cash: { label: "Carteira (dinheiro)", icon: "wallet" },
  investment: { label: "Investimento", icon: "trendingUp" },
  other: { label: "Outra", icon: "coins" },
} as const satisfies Record<string, { label: string; icon: IconKey }>

export type AccountTypeKey = keyof typeof ACCOUNT_TYPES

export const BUDGET_GROUPS = {
  essentials: {
    label: "Essencial",
    hint: "Contas que não dá para cortar: moradia, mercado, saúde.",
  },
  lifestyle: {
    label: "Estilo de vida",
    hint: "Gastos que você escolhe: lazer, restaurantes, compras.",
  },
  savings: { label: "Poupança e investimentos", hint: "O que você guarda para o futuro." },
} as const

export type BudgetGroupKey = keyof typeof BUDGET_GROUPS
