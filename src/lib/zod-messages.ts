import { z } from "zod"

const n = (v: number | bigint) => Number(v).toLocaleString("pt-BR")

/**
 * Friendly pt-BR text for validation problems that have no message of their own in the schema.
 * Schema messages always win (Zod: per-schema error > customError), so this only replaces Zod's
 * English defaults, which must never reach the person (spec: friendly, no jargon).
 */
export const friendlyZodError: z.core.$ZodErrorMap = (issue) => {
  switch (issue.code) {
    case "invalid_type":
      return issue.input === undefined || issue.input === null || issue.input === ""
        ? "Preencha este campo."
        : "Confira este campo."
    case "too_small":
      if (issue.origin === "string") {
        return Number(issue.minimum) <= 1
          ? "Preencha este campo."
          : `Use pelo menos ${n(issue.minimum)} caracteres.`
      }
      if (issue.origin === "array" || issue.origin === "set") return "Escolha pelo menos um item."
      return `O valor mínimo é ${n(issue.minimum)}.`
    case "too_big":
      if (issue.origin === "string") return `Use no máximo ${n(issue.maximum)} caracteres.`
      if (issue.origin === "array" || issue.origin === "set") {
        return `Escolha no máximo ${n(issue.maximum)} itens.`
      }
      return "Esse valor é alto demais."
    case "invalid_format":
      if (issue.format === "email") return "Digite um e-mail válido."
      if (issue.format === "uuid" || issue.format === "guid") {
        return "Não encontramos esse item. Atualize a página e tente de novo."
      }
      if (issue.format === "date" || issue.format === "datetime") return "Digite uma data válida."
      return "Confira o formato deste campo."
    case "invalid_value":
      return "Escolha uma das opções."
    default:
      return "Confira os dados informados."
  }
}

let installed = false
/** Installs the pt-BR messages once (server actions and client forms both import this). */
export function installFriendlyZodErrors() {
  if (installed) return
  installed = true
  z.config({ customError: friendlyZodError })
}

installFriendlyZodErrors()
