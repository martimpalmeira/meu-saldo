import { describe, expect, it } from "vitest"
import {
  dayInMonth,
  installmentDate,
  invoiceForMonth,
  invoiceForPurchase,
  invoiceLabel,
  invoiceStatus,
} from "@/lib/invoice"

const closes25due5 = { closingDay: 25, dueDay: 5 }
const closes3due10 = { closingDay: 3, dueDay: 10 }

describe("invoice of a purchase (spec 6.3)", () => {
  it("before the closing day goes into the invoice that closes this month", () => {
    expect(invoiceForPurchase(closes25due5, "2027-03-24")).toEqual({
      referenceMonth: "2027-04",
      closingDate: "2027-03-25",
      dueDate: "2027-04-05",
    })
    expect(invoiceForPurchase(closes3due10, "2027-03-02")).toEqual({
      referenceMonth: "2027-03",
      closingDate: "2027-03-03",
      dueDate: "2027-03-10",
    })
  })

  it("on the closing day or after goes into the next invoice", () => {
    expect(invoiceForPurchase(closes25due5, "2027-03-25").referenceMonth).toBe("2027-05")
    expect(invoiceForPurchase(closes25due5, "2027-03-31").referenceMonth).toBe("2027-05")
    expect(invoiceForPurchase(closes3due10, "2027-03-03")).toEqual({
      referenceMonth: "2027-04",
      closingDate: "2027-04-03",
      dueDate: "2027-04-10",
    })
  })

  it("turns the year", () => {
    expect(invoiceForPurchase(closes25due5, "2026-12-26")).toEqual({
      referenceMonth: "2027-02",
      closingDate: "2027-01-25",
      dueDate: "2027-02-05",
    })
    expect(invoiceForPurchase(closes25due5, "2026-12-10").referenceMonth).toBe("2027-01")
  })

  it("treats day 31 in short months as the last day", () => {
    const closes31due10 = { closingDay: 31, dueDay: 10 }
    // February has no 31: the invoice closes on 28/02 (29 in leap years).
    expect(invoiceForPurchase(closes31due10, "2027-02-27")).toEqual({
      referenceMonth: "2027-03",
      closingDate: "2027-02-28",
      dueDate: "2027-03-10",
    })
    expect(invoiceForPurchase(closes31due10, "2027-02-28").closingDate).toBe("2027-03-31")
    expect(invoiceForPurchase(closes31due10, "2028-02-28").closingDate).toBe("2028-02-29")
    expect(invoiceForPurchase(closes31due10, "2027-04-30").closingDate).toBe("2027-05-31")
    const closes20due31 = { closingDay: 20, dueDay: 31 }
    expect(invoiceForPurchase(closes20due31, "2027-02-01").dueDate).toBe("2027-02-28")
  })

  it("puts each installment in the following invoices", () => {
    // Acceptance: R$ 100 in 3x on the closing day lands in the next 3 invoices.
    const months = [0, 1, 2].map((i) => invoiceForPurchase(closes25due5, "2027-03-25", i))
    expect(months.map((m) => m.referenceMonth)).toEqual(["2027-05", "2027-06", "2027-07"])
    expect(months.map((m) => m.closingDate)).toEqual(["2027-04-25", "2027-05-25", "2027-06-25"])
  })

  it("finds an invoice by its name and back", () => {
    for (const card of [closes25due5, closes3due10, { closingDay: 10, dueDay: 10 }]) {
      const invoice = invoiceForPurchase(card, "2027-07-15")
      expect(invoiceForMonth(card, invoice.referenceMonth)).toEqual(invoice)
    }
  })
})

describe("helpers", () => {
  it("clamps days and spreads installment dates", () => {
    expect(dayInMonth("2027-02", 30)).toBe("2027-02-28")
    expect(dayInMonth("2027-04", 31)).toBe("2027-04-30")
    expect(installmentDate("2027-01-31", 0)).toBe("2027-01-31")
    expect(installmentDate("2027-01-31", 1)).toBe("2027-02-28")
    expect(installmentDate("2027-01-31", 2)).toBe("2027-03-31")
    expect(installmentDate("2026-11-15", 3)).toBe("2027-02-15")
  })

  it("computes the status shown to the user", () => {
    const base = { closingDate: "2027-03-25", totalCents: 10000n, paidCents: 0n }
    expect(invoiceStatus(base, "2027-03-24")).toBe("open")
    expect(invoiceStatus(base, "2027-03-25")).toBe("closed")
    expect(invoiceStatus({ ...base, paidCents: 9999n }, "2027-04-01")).toBe("closed")
    expect(invoiceStatus({ ...base, paidCents: 10000n }, "2027-03-01")).toBe("paid")
    expect(invoiceStatus({ ...base, totalCents: 0n }, "2027-04-01")).toBe("closed")
  })

  it("names invoices by the due month", () => {
    expect(invoiceLabel("2027-04")).toBe("Fatura de abril de 2027")
  })
})
