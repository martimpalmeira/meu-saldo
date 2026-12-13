import { describe, expect, it } from "vitest"
import { z } from "zod"
import "@/lib/zod-messages"

const msg = (schema: z.ZodType, input: unknown) => schema.safeParse(input).error?.issues[0]?.message

describe("pt-BR validation messages", () => {
  it("replaces Zod's English defaults", () => {
    expect(msg(z.string(), undefined)).toBe("Preencha este campo.")
    expect(msg(z.string(), 3)).toBe("Confira este campo.")
    expect(msg(z.string().min(1), "")).toBe("Preencha este campo.")
    expect(msg(z.string().min(8), "abc")).toBe("Use pelo menos 8 caracteres.")
    expect(msg(z.string().max(1000), "a".repeat(1001))).toBe("Use no máximo 1.000 caracteres.")
    expect(msg(z.number().int().max(48), 49)).toBe("Esse valor é alto demais.")
    expect(msg(z.number().min(2), 1)).toBe("O valor mínimo é 2.")
    expect(msg(z.array(z.string()).min(1), [])).toBe("Escolha pelo menos um item.")
    expect(msg(z.array(z.string()).max(2), ["a", "b", "c"])).toBe("Escolha no máximo 2 itens.")
    expect(msg(z.email(), "nope")).toBe("Digite um e-mail válido.")
    expect(msg(z.uuid(), "1 OR 1=1")).toMatch(/Atualize a página/)
    expect(msg(z.enum(["a", "b"]), "c")).toBe("Escolha uma das opções.")
    expect(msg(z.strictObject({}), { x: 1 })).toBe("Confira os dados informados.")
  })

  it("keeps messages written in the schema", () => {
    expect(msg(z.string().min(1, "Dê um nome para a conta."), "")).toBe("Dê um nome para a conta.")
  })
})
