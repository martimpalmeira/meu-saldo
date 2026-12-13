import type { AuditEvent } from "@/server/db/schema/audit"

/** pt-BR labels for the security history. */
export const AUDIT_EVENT_LABELS: Record<AuditEvent, string> = {
  login: "Entrada na conta",
  login_failed: "Tentativa de entrada com senha errada",
  logout: "Saída da conta",
  password_changed: "Senha alterada",
  password_reset: "Senha redefinida pelo e-mail",
  password_set: "Senha criada",
  two_factor_enabled: "Verificação em duas etapas ativada",
  two_factor_disabled: "Verificação em duas etapas desativada",
  backup_codes_regenerated: "Novos códigos de backup gerados",
  session_revoked: "Sessão encerrada em outro aparelho",
  other_sessions_revoked: "Outras sessões encerradas",
  email_verified: "E-mail confirmado",
  email_change_requested: "Pedido de troca de e-mail",
  data_exported: "Dados exportados",
  account_deleted: "Conta excluída",
}

export const ALERT_EVENTS: ReadonlySet<AuditEvent> = new Set([
  "login_failed",
  "two_factor_disabled",
  "password_reset",
  "email_change_requested",
])

export function formatDateTime(date: Date, timeZone = "America/Sao_Paulo") {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date)
}
