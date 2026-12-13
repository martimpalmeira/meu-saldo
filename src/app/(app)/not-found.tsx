import { Compass } from "lucide-react"
import Link from "next/link"
import { EmptyState } from "@/components/shared/empty-state"
import { Button } from "@/components/ui/button"

/** notFound() inside the signed-in area (e.g. a deleted account or goal): keeps the app shell. */
export default function AppNotFound() {
  return (
    <EmptyState
      icon={Compass}
      title="Não encontramos isso"
      description="Talvez tenha sido excluído ou o endereço esteja errado."
      action={
        <Button asChild>
          <Link href="/inicio">Voltar para o início</Link>
        </Button>
      }
      className="py-16"
    />
  )
}
