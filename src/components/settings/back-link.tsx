import { ArrowLeft } from "lucide-react"
import Link from "next/link"

export function SettingsBackLink() {
  return (
    <Link
      href="/configuracoes"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Configurações
    </Link>
  )
}
