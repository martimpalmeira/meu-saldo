import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { MoneyInput } from "@/components/forms/money-input"

const nbsp = (s: string) => s.replace(/ /g, " ")

function Harness({
  allowNegative = false,
  initial = 0n,
}: {
  allowNegative?: boolean
  initial?: bigint
}) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <MoneyInput
        aria-label="Valor"
        value={value}
        onValueChange={setValue}
        allowNegative={allowNegative}
      />
      <output data-testid="cents">{value.toString()}</output>
    </>
  )
}

describe("MoneyInput", () => {
  it("fills from the right as digits are typed", async () => {
    render(<Harness />)
    const input = screen.getByLabelText("Valor")
    expect(input).toHaveAttribute("inputmode", "numeric")
    await userEvent.type(input, "1234")
    expect(input).toHaveValue(nbsp("R$ 12,34"))
    expect(screen.getByTestId("cents")).toHaveTextContent("1234")
  })

  it("removes the last digit on backspace", async () => {
    render(<Harness initial={1234n} />)
    const input = screen.getByLabelText("Valor")
    await userEvent.type(input, "{backspace}")
    expect(screen.getByTestId("cents")).toHaveTextContent("123")
  })

  it("toggles the sign with an accessible button", async () => {
    render(<Harness allowNegative initial={500n} />)
    const toggle = screen.getByRole("button", { name: /Valor positivo/ })
    expect(toggle).toHaveAttribute("aria-pressed", "false")
    await userEvent.click(toggle)
    expect(screen.getByTestId("cents")).toHaveTextContent("-500")
    expect(screen.getByLabelText("Valor")).toHaveValue(`− ${nbsp("R$ 5,00")}`)
    expect(screen.getByRole("button", { name: /Valor negativo/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
  })
})

describe("MoneyInput caret", () => {
  it("appends digits even when the caret starts at the beginning", async () => {
    render(<Harness />)
    const input = screen.getByLabelText("Valor") as HTMLInputElement
    input.focus()
    input.setSelectionRange(0, 0)
    await userEvent.keyboard("123456")
    expect(screen.getByTestId("cents")).toHaveTextContent("123456")
  })
})
