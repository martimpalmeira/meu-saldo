import { env } from "@/lib/env"

/** Facts shared by the Termos de Uso and the Política de Privacidade. */
export const LEGAL = {
  updatedAt: "13 de dezembro de 2026",
  /** Filled from the environment before launch; the texts read well either way. */
  controller: env.NEXT_PUBLIC_LEGAL_NAME ?? null,
  contactEmail: env.NEXT_PUBLIC_CONTACT_EMAIL ?? null,
  minimumAge: 18,
  securityLogMonths: 12,
} as const
