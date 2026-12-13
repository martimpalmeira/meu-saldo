import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { PasswordInput } from "@/components/auth/password-input"
import { PasswordStrengthMeter } from "@/components/auth/password-strength-meter"

describe("PasswordInput", () => {
  it("toggles visibility with an accessible button", async () => {
    render(<PasswordInput aria-label="Senha" defaultValue="segredo" />)
    const input = screen.getByLabelText("Senha")
    expect(input).toHaveAttribute("type", "password")
    await userEvent.click(screen.getByRole("button", { name: "Mostrar senha" }))
    expect(input).toHaveAttribute("type", "text")
    expect(screen.getByRole("button", { name: "Esconder senha" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
  })
})

describe("PasswordStrengthMeter", () => {
  it("renders nothing for an empty password", () => {
    const { container } = render(<PasswordStrengthMeter password="" />)
    expect(container).toBeEmptyDOMElement()
  })

  it("announces the strength label in text, not only color", () => {
    render(<PasswordStrengthMeter password="Cafe-com-Pao-na-Praia-77" />)
    expect(screen.getByText("Forte")).toBeInTheDocument()
  })
})
