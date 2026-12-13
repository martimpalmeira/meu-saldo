"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth-client"
import { authErrorMessage } from "@/lib/auth-errors"
import { FormAlert } from "./form-alert"
import { pendingEmail } from "./pending-email"

const COOLDOWN_SECONDS = 60

export function ResendVerification() {
  const [email, setEmail] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null)

  useEffect(() => {
    // sessionStorage is only available in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmail(pendingEmail.get())
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  if (!email) return null

  return (
    <div className="space-y-3">
      {message ? <FormAlert tone={message.tone}>{message.text}</FormAlert> : null}
      <Button
        variant="outline"
        className="w-full"
        disabled={cooldown > 0}
        onClick={async () => {
          setMessage(null)
          const { error } = await authClient.sendVerificationEmail({
            email,
            callbackURL: "/verificar-email/confirmado",
          })
          if (error) {
            setMessage({ tone: "error", text: authErrorMessage(error) })
            return
          }
          setCooldown(COOLDOWN_SECONDS)
          setMessage({
            tone: "success",
            text: "Enviamos um novo link. Confira sua caixa de entrada.",
          })
        }}
      >
        {cooldown > 0 ? `Reenviar em ${cooldown}s` : "Reenviar e-mail"}
      </Button>
    </div>
  )
}
