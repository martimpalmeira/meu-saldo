"use client"

import { Ellipsis, Plus } from "lucide-react"
import { usePathname } from "next/navigation"
import { useQuickAdd } from "@/components/forms/quick-add"
import { cn } from "@/lib/utils"
import { isActivePath, MORE_ITEMS, NAV, type NavItem } from "./nav-config"
import { NavLink } from "./nav-link"

function Tab({
  item,
  active,
}: {
  item: Pick<NavItem, "href" | "label" | "icon">
  active: boolean
}) {
  const Icon = item.icon
  return (
    <NavLink
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[0.7rem] font-medium transition-colors",
        active ? "text-primary" : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon aria-hidden className={cn("size-5", active && "stroke-[2.4]")} />
      {item.label}
    </NavLink>
  )
}

/** Mobile bottom navigation: Início, Transações, "+", Relatórios, Mais (spec 2). */
export function BottomNav() {
  const pathname = usePathname()
  const { open } = useQuickAdd()
  const moreActive =
    pathname === "/mais" || MORE_ITEMS.some((item) => isActivePath(pathname, item.href))

  return (
    <nav
      aria-label="Navegação principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-card/85 md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center gap-1 px-2">
        <Tab item={NAV.inicio} active={isActivePath(pathname, NAV.inicio.href)} />
        <Tab item={NAV.transacoes} active={isActivePath(pathname, NAV.transacoes.href)} />
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            onClick={() => open()}
            aria-label="Novo lançamento"
            className="-mt-6 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lifted ring-4 ring-background transition-transform active:scale-95"
          >
            <Plus aria-hidden className="size-7" />
          </button>
        </div>
        <Tab item={NAV.relatorios} active={isActivePath(pathname, NAV.relatorios.href)} />
        <Tab item={{ href: "/mais", label: "Mais", icon: Ellipsis }} active={moreActive} />
      </div>
    </nav>
  )
}
