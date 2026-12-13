import Link from "next/link"
import { Logo } from "@/components/brand/logo"
import { QuickAddButton } from "@/components/forms/quick-add"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { NotificationBell } from "./notification-bell"
import { type MenuUser, UserMenu } from "./user-menu"

export function AppHeader({ user, unread }: { user: MenuUser; unread: number }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/70 md:px-6">
      <SidebarTrigger
        className="hidden md:inline-flex"
        aria-label="Recolher ou expandir menu lateral"
      />
      <Link href="/inicio" className="md:hidden" aria-label="Meu Saldo, ir para o início">
        <Logo markClassName="size-7" />
      </Link>
      <div className="ml-auto flex items-center gap-1.5">
        <QuickAddButton className="hidden md:inline-flex" />
        <NotificationBell unread={unread} />
        <UserMenu user={user} />
      </div>
    </header>
  )
}
