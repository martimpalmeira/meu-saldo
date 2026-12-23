"use client"

import { Laptop, MapPin, Smartphone } from "lucide-react"
import { useTransition } from "react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { callAction } from "@/lib/offline/call-action"
import { revokeOtherSessionsAction, revokeSessionAction } from "@/server/actions/security"

export type SessionItem = {
  id: string
  device: string
  mobile: boolean
  location: string | null
  lastActive: string
  current: boolean
}

function SessionRow({ item }: { item: SessionItem }) {
  const [pending, startTransition] = useTransition()
  const Icon = item.mobile ? Smartphone : Laptop
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
        <Icon aria-hidden className="size-5 text-muted-foreground" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {item.device}
          {item.current ? (
            <Badge variant="secondary" className="bg-primary-soft text-primary-soft-foreground">
              Este aparelho
            </Badge>
          ) : null}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          {item.location ? (
            <span className="inline-flex items-center gap-1">
              <MapPin aria-hidden className="size-3.5" />
              {item.location}
            </span>
          ) : null}
          <span>Último acesso: {item.lastActive}</span>
        </p>
      </div>
      {!item.current ? (
        <Button
          variant="outline"
          size="sm"
          disabled={pending}
          aria-label={`Encerrar sessão: ${item.device}`}
          onClick={() =>
            startTransition(async () => {
              const result = await callAction(revokeSessionAction({ sessionId: item.id }))
              if (result.ok) toast.success("Sessão encerrada.")
              else toast.error(result.error)
            })
          }
        >
          {pending ? "Encerrando..." : "Encerrar"}
        </Button>
      ) : null}
    </li>
  )
}

export function SessionsCard({ sessions }: { sessions: SessionItem[] }) {
  const [pending, startTransition] = useTransition()
  const others = sessions.filter((s) => !s.current).length
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Aparelhos conectados</CardTitle>
        <CardDescription>
          Onde sua conta está aberta agora. Não reconhece algum? Encerre e troque sua senha.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y">
          {sessions.map((s) => (
            <SessionRow key={s.id} item={s} />
          ))}
        </ul>
        {others > 0 ? (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await callAction(revokeOtherSessionsAction())
                if (result.ok) toast.success("Pronto! Só este aparelho continua conectado.")
                else toast.error(result.error)
              })
            }
          >
            {pending ? "Encerrando..." : "Sair de todos os outros aparelhos"}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  )
}
