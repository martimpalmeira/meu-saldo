"use client"

import { LogOut, Settings, ShieldCheck } from "lucide-react"
import Link from "next/link"
import { useTransition } from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { signOutAction } from "@/server/actions/security"
import { ThemeSubMenu } from "./theme-menu"

export type MenuUser = { name: string; email: string; image: string | null }

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase()
}

export function UserMenu({ user }: { user: MenuUser }) {
  const [pending, startTransition] = useTransition()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full">
          <Avatar className="size-9">
            {user.image ? (
              <AvatarImage src={user.image} alt="" referrerPolicy="no-referrer" />
            ) : null}
            <AvatarFallback className="bg-primary-soft text-sm font-semibold text-primary-soft-foreground">
              {initials(user.name) || "?"}
            </AvatarFallback>
          </Avatar>
          {/* The visible initials stay part of the name (WCAG 2.5.3, label in name). */}
          <span className="sr-only">: abrir menu da conta</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate text-sm font-semibold text-foreground">{user.name}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/configuracoes">
              <Settings aria-hidden />
              Configurações
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/configuracoes/seguranca">
              <ShieldCheck aria-hidden />
              Segurança
            </Link>
          </DropdownMenuItem>
          <ThemeSubMenu />
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={pending}
          onSelect={(event) => {
            event.preventDefault()
            startTransition(() => signOutAction())
          }}
        >
          <LogOut aria-hidden />
          {pending ? "Saindo..." : "Sair"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
