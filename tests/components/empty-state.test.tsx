import { render, screen } from "@testing-library/react"
import { Wallet } from "lucide-react"
import { describe, expect, it } from "vitest"
import { EmptyState } from "@/components/shared/empty-state"

describe("<EmptyState />", () => {
  it("renders a friendly message and the main action", () => {
    render(
      <EmptyState
        icon={Wallet}
        title="Você ainda não tem contas"
        description="Cadastre sua primeira conta."
        action={<button type="button">Criar conta</button>}
      />,
    )
    expect(screen.getByRole("heading", { name: "Você ainda não tem contas" })).toBeInTheDocument()
    expect(screen.getByText("Cadastre sua primeira conta.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Criar conta" })).toBeInTheDocument()
  })
})
