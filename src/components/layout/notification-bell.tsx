import { Bell } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"

/** Bell with unread counter. The counter is wired to real notifications in Fase 6. */
export function NotificationBell({ unread = 0 }: { unread?: number }) {
  const label =
    unread > 0
      ? `Notificações: ${unread} ${unread === 1 ? "não lida" : "não lidas"}`
      : "Notificações"
  return (
    <Button asChild variant="ghost" size="icon" className="relative rounded-full">
      <Link href="/notificacoes" aria-label={label}>
        <Bell aria-hidden className="size-5" />
        {unread > 0 ? (
          <span className="absolute top-1 right-1 flex min-w-4.5 items-center justify-center rounded-full bg-negative px-1 text-[0.65rem] leading-4.5 font-semibold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </Link>
    </Button>
  )
}
