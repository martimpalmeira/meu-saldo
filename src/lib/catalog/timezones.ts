/** Brazilian time zones with friendly names; other IANA zones are listed after them. */
export const BRAZIL_TIMEZONES = [
  { value: "America/Sao_Paulo", label: "Brasília (SP, RJ, MG, Sul, GO, DF, BA, Nordeste)" },
  { value: "America/Manaus", label: "Amazonas (Manaus)" },
  { value: "America/Cuiaba", label: "Mato Grosso (Cuiabá)" },
  { value: "America/Campo_Grande", label: "Mato Grosso do Sul (Campo Grande)" },
  { value: "America/Porto_Velho", label: "Rondônia (Porto Velho)" },
  { value: "America/Boa_Vista", label: "Roraima (Boa Vista)" },
  { value: "America/Rio_Branco", label: "Acre (Rio Branco)" },
  { value: "America/Noronha", label: "Fernando de Noronha" },
] as const

export function otherTimezones(): string[] {
  const brazil = new Set<string>(BRAZIL_TIMEZONES.map((t) => t.value))
  const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : []
  return all.filter((tz) => !brazil.has(tz))
}
