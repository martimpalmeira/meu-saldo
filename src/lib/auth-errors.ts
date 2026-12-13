/** Maps Better Auth error codes/statuses to friendly pt-BR messages. Never reveals whether an e-mail exists. */

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou senha incorretos. Confira e tente de novo.",
  INVALID_PASSWORD: "Senha incorreta. Confira e tente de novo.",
  INVALID_EMAIL: "Esse e-mail não parece válido.",
  EMAIL_NOT_VERIFIED:
    "Você ainda não confirmou seu e-mail. Enviamos um novo link para sua caixa de entrada.",
  PASSWORD_COMPROMISED:
    "Essa senha já apareceu em vazamentos de dados na internet. Escolha outra, por segurança.",
  PASSWORD_TOO_SHORT: "A senha precisa ter pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "A senha pode ter no máximo 128 caracteres.",
  INVALID_TOKEN: "Este link não vale mais. Peça um novo e use em até 1 hora.",
  TOKEN_EXPIRED: "Este link expirou. Peça um novo e use em até 1 hora.",
  INVALID_CODE: "Código incorreto. Confira no seu aplicativo autenticador e tente de novo.",
  INVALID_BACKUP_CODE: "Código de backup incorreto ou já usado.",
  INVALID_TWO_FACTOR_COOKIE: "Sua verificação expirou. Entre de novo com seu e-mail e senha.",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE:
    "Muitas tentativas com código errado. Entre de novo com seu e-mail e senha.",
  ACCOUNT_TEMPORARILY_LOCKED:
    "Por segurança, a verificação foi bloqueada por alguns minutos. Tente mais tarde.",
  TOTP_ALREADY_ENABLED: "A verificação em duas etapas já está ativa.",
  TWO_FACTOR_NOT_ENABLED: "A verificação em duas etapas não está ativa.",
  SESSION_EXPIRED: "Sua sessão expirou. Entre de novo para continuar.",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "Sua conta não tem senha cadastrada. Você entra com o Google.",
}

export const GENERIC_ERROR = "Algo deu errado. Tente de novo em instantes."
export const RATE_LIMIT_ERROR =
  "Muitas tentativas seguidas. Por segurança, aguarde um minuto e tente de novo."

export type AuthErrorLike =
  { code?: string | null; status?: number; message?: string | null } | null | undefined

export function authErrorMessage(error: AuthErrorLike, fallback = GENERIC_ERROR): string {
  if (!error) return fallback
  if (error.status === 429) return RATE_LIMIT_ERROR
  if (error.code && MESSAGES[error.code]) return MESSAGES[error.code]!
  if (error.status === 403) return MESSAGES.EMAIL_NOT_VERIFIED!
  return fallback
}
