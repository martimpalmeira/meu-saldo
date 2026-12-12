import type { LucideIcon } from "lucide-react"
import {
  ArrowLeftRight,
  Bell,
  ChartColumnBig,
  ChartPie,
  CreditCard,
  House,
  Landmark,
  Repeat,
  Settings,
  Tags,
  Target,
} from "lucide-react"
import type { Route } from "next"

export type NavItem = {
  href: Route
  label: string
  icon: LucideIcon
  description: string
}

export const NAV = {
  inicio: { href: "/inicio", label: "Início", icon: House, description: "Resumo do seu mês" },
  transacoes: {
    href: "/transacoes",
    label: "Transações",
    icon: ArrowLeftRight,
    description: "Tudo o que entrou e saiu",
  },
  relatorios: {
    href: "/relatorios",
    label: "Relatórios",
    icon: ChartColumnBig,
    description: "Entenda para onde vai o dinheiro",
  },
  contas: { href: "/contas", label: "Contas", icon: Landmark, description: "Bancos e carteira" },
  cartoes: {
    href: "/cartoes",
    label: "Cartões",
    icon: CreditCard,
    description: "Faturas, limites e parcelas",
  },
  categorias: {
    href: "/categorias",
    label: "Categorias",
    icon: Tags,
    description: "Organize seus gastos e receitas",
  },
  orcamentos: {
    href: "/orcamentos",
    label: "Orçamentos",
    icon: ChartPie,
    description: "Quanto você quer gastar por categoria",
  },
  metas: {
    href: "/metas",
    label: "Metas",
    icon: Target,
    description: "Guarde dinheiro para seus sonhos",
  },
  recorrentes: {
    href: "/recorrentes",
    label: "Recorrentes",
    icon: Repeat,
    description: "Contas fixas e lançamentos que se repetem",
  },
  notificacoes: {
    href: "/notificacoes",
    label: "Notificações",
    icon: Bell,
    description: "Alertas de orçamento, faturas e metas",
  },
  configuracoes: {
    href: "/configuracoes",
    label: "Configurações",
    icon: Settings,
    description: "Perfil, segurança, tema e seus dados",
  },
} satisfies Record<string, NavItem>

export const SIDEBAR_GROUPS: { label: string; items: NavItem[] }[] = [
  { label: "Visão geral", items: [NAV.inicio, NAV.transacoes, NAV.relatorios] },
  {
    label: "Organização",
    items: [NAV.contas, NAV.cartoes, NAV.orcamentos, NAV.metas, NAV.recorrentes, NAV.categorias],
  },
]

/** Items listed on the mobile "Mais" screen (everything not in the bottom bar). */
export const MORE_ITEMS: NavItem[] = [
  NAV.contas,
  NAV.cartoes,
  NAV.orcamentos,
  NAV.metas,
  NAV.recorrentes,
  NAV.categorias,
  NAV.notificacoes,
  NAV.configuracoes,
]

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}
