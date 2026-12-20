import { fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { IconPicker, normalizeSearch, searchIcons } from "@/components/forms/icon-picker"
import { ICON_KEYS, type IconKey } from "@/lib/catalog/icons"

function Harness({ options, onSubmit }: { options?: IconKey[]; onSubmit?: () => void }) {
  const [icon, setIcon] = useState<IconKey>("cart")
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit?.()
      }}
    >
      <IconPicker value={icon} onChange={setIcon} options={options} />
      <output data-testid="value">{icon}</output>
    </form>
  )
}

describe("icon search", () => {
  it("ignores accents and case and matches the start of names and keywords", () => {
    expect(normalizeSearch("  Açougue ")).toBe("acougue")
    expect(searchIcons(ICON_KEYS, "acougue")).toEqual(["beef"])
    expect(searchIcons(ICON_KEYS, "uber")).toContain("carFront")
    expect(searchIcons(ICON_KEYS, "PET")).toEqual(
      expect.arrayContaining(["dog", "cat", "bone", "paw", "bird", "rabbit", "turtle"]),
    )
    // Only word starts count: "competição" (Esportes) and "espetáculo" (Teatro) are not pets.
    expect(searchIcons(ICON_KEYS, "pet")).not.toContain("trophy")
    expect(searchIcons(ICON_KEYS, "pet")).not.toContain("drama")
    expect(searchIcons(ICON_KEYS, "viag")).toEqual(expect.arrayContaining(["luggage", "plane"]))
    expect(searchIcons(ICON_KEYS, "condicionado")).toContain("thermometer")
    expect(searchIcons(ICON_KEYS, "material escolar")).toEqual(
      expect.arrayContaining(["backpack", "notebook", "pencil"]),
    )
    expect(searchIcons(ICON_KEYS, "")).toBe(ICON_KEYS)
  })
})

describe("<IconPicker />", () => {
  it("shows the full catalog by group and filters it with the search box", () => {
    render(<Harness />)
    expect(screen.getByRole("group", { name: "Alimentação" })).toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Família e pets" })).toBeInTheDocument()
    expect(screen.getAllByRole("radio")).toHaveLength(ICON_KEYS.length)

    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar ícone" }), {
      target: { value: "farmacia" },
    })
    expect(screen.queryByRole("group", { name: "Alimentação" })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole("radio", { name: "Remédio" }))
    expect(screen.getByTestId("value")).toHaveTextContent("pill")
  })

  it("says so when nothing matches, and Enter in the search does not submit the form", () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} />)
    const search = screen.getByRole("searchbox", { name: "Buscar ícone" })
    fireEvent.change(search, { target: { value: "xyzabc" } })
    expect(screen.getByText(/Nenhum ícone encontrado/)).toBeInTheDocument()
    fireEvent.keyDown(search, { key: "Enter" })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("keeps short lists simple: no search box and no groups", () => {
    render(<Harness options={["cart", "wallet", "piggy"]} />)
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument()
    const radios = screen.getAllByRole("radio")
    expect(radios).toHaveLength(3)
    expect(within(radios[0]!.closest("fieldset")!).queryByRole("group")).not.toBeInTheDocument()
  })
})
