import "server-only"

import { mkdir, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { render } from "react-email"
import { Resend } from "resend"
import { ActionEmail } from "@/emails/action-email"
import { env, isProductionDeployment } from "@/lib/env"
import { emailMessages } from "./messages"

type Messages = typeof emailMessages
type MessageKey = keyof Messages

export type SendEmailInput<K extends MessageKey> = {
  to: string
  template: K
  data: Parameters<Messages[K]>[0]
}

let resendClient: Resend | null = null

function transport(): "resend" | "console" | "file" {
  const selected = env.MAIL_TRANSPORT ?? (env.RESEND_API_KEY ? "resend" : "console")
  if (isProductionDeployment && selected !== "resend") {
    throw new Error("E-mail delivery requires RESEND_API_KEY in production")
  }
  if (selected === "console" && env.NODE_ENV === "production" && env.VERCEL_ENV) {
    throw new Error("Console mail transport is not allowed on deployed environments")
  }
  return selected
}

export function appUrl() {
  return (env.BETTER_AUTH_URL ?? env.NEXT_PUBLIC_APP_URL).replace(/\/$/, "")
}

/**
 * Renders and sends a transactional e-mail.
 * Logs never include recipients' data, links or tokens (only the template name).
 */
export async function sendEmail<K extends MessageKey>({ to, template, data }: SendEmailInput<K>) {
  const build = emailMessages[template] as (input: typeof data) => ReturnType<Messages[K]>
  const { subject, ...message } = build(data)
  const element = <ActionEmail appUrl={appUrl()} {...message} />
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })])

  const mode = transport()
  if (mode === "resend") {
    if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY is not set")
    resendClient ??= new Resend(env.RESEND_API_KEY)
    const { error } = await resendClient.emails.send({
      from: env.EMAIL_FROM,
      to,
      subject,
      html,
      text,
    })
    if (error) throw new Error(`Failed to send "${template}" e-mail: ${error.name}`)
    return
  }

  if (mode === "file") {
    const dir = join(process.cwd(), ".mail-outbox")
    await mkdir(dir, { recursive: true })
    const file = join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`)
    // Written to a temp name and renamed, so a reader never sees a half-written file.
    const temp = `${file}.tmp`
    await writeFile(temp, JSON.stringify({ to, template, subject, text, action: message.action }))
    await rename(temp, file)
    return
  }

  // Development only: lets you click verification/reset links without an e-mail provider.
  console.warn(
    `\n[e-mail:${template}] para ${to}\n  ${subject}${message.action ? `\n  ${message.action.label}: ${message.action.url}` : ""}\n`,
  )
}
