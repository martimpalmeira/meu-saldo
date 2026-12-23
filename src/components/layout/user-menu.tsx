"use client"

import { LogOut, Settings, ShieldCheck } from "lucide-react"
import Link from "next/link"
import { unstable_rethrow } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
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
import { OFFLINE_ERROR, UNREACHABLE_ERROR } from "@/lib/offline/call-action"
import { sendNow } from "@/lib/offline/outbox"
import { clearSnapshot, listEntries } from "@/lib/offline/storage"
import { signOutAction } from "@/server/actions/security"
import { ThemeSubMenu } from "./theme-menu"

export type MenuUser = { name: string; email: string; image: string | null }

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase()
}

/** Signs out and erases the names kept on the device for the offline form. */
async function leave(): Promise<string | void> {
  try {
    await signOutAction()
  } catch (error) {
    // The redirect to /entrar also arrives as an error: the user did sign out.
    try {
      unstable_rethrow(error)
    } catch (redirect) {
      await clearSnapshot().catch(() => undefined)
      throw redirect
    }
    return navigator.onLine ? UNREACHABLE_ERROR : OFFLINE_ERROR
  }
  await clearSnapshot().catch(() => undefined)
}

export function UserMenu({ user, userId }: { user: MenuUser; userId: string }) {
  const [pending, setPending] = useState(false)
  const [waiting, setWaiting] = useState(0)

  async function signOut() {
    setPending(true)
    try {
      // Last chance to send what is still on the device.
      await sendNow()
      const left = await listEntries(userId).catch(() => [])
      if (left.length > 0) {
        setWaiting(left.length)
        return
      }
      const error = await leave()
      if (error) toast.error(error)
    } finally {
      setPending(false)
    }
  }

  return (
    <>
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
              void signOut()
            }}
          >
            <LogOut aria-hidden />
            {pending ? "Saindo..." : "Sair"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={waiting > 0}
        onOpenChange={(open) => (open ? null : setWaiting(0))}
        title="Sair com lançamentos por enviar?"
        description={
          waiting === 1
            ? "Um lançamento ainda não foi enviado. Ele continua guardado neste aparelho e vai ser enviado quando você entrar de novo aqui."
            : `${waiting} lançamentos ainda não foram enviados. Eles continuam guardados neste aparelho e vão ser enviados quando você entrar de novo aqui.`
        }
        confirmLabel="Sair mesmo assim"
        destructive={false}
        onConfirm={leave}
      />
    </>
  )
}
