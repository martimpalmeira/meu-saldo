import { describe, expect, it } from "vitest"
import {
  addDays,
  addMonths,
  formatDayLabel,
  formatMonthLabel,
  formatShortDate,
  isIsoDate,
  isIsoMonth,
  monthBounds,
  todayInTimeZone,
} from "@/lib/dates"

describe("calendar dates", () => {
  it("validates real dates only", () => {
    expect(isIsoDate("2024-02-29")).toBe(true)
    expect(isIsoDate("2026-02-29")).toBe(false)
    expect(isIsoDate("2026-02-30")).toBe(false)
    expect(isIsoDate("2026-13-01")).toBe(false)
    expect(isIsoDate("26-01-01")).toBe(false)
    expect(isIsoDate("1800-01-01")).toBe(false)
    expect(isIsoMonth("2026-12")).toBe(true)
    expect(isIsoMonth("2026-00")).toBe(false)
  })

  it("computes today in the user's time zone", () => {
    // 02:30 UTC on the 13th is still the 12th in Brazil.
    const instant = new Date("2026-12-13T02:30:00Z")
    expect(todayInTimeZone("America/Sao_Paulo", instant)).toBe("2026-12-12")
    expect(todayInTimeZone("America/Manaus", instant)).toBe("2026-12-12")
    expect(todayInTimeZone("UTC", instant)).toBe("2026-12-13")
    expect(todayInTimeZone("Asia/Tokyo", new Date("2026-12-31T16:00:00Z"))).toBe("2027-01-01")
  })

  it("adds days and months across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29")
    expect(addMonths("2026-01", -1)).toBe("2025-12")
    expect(addMonths("2026-12", 13)).toBe("2028-01")
  })

  it("knows the last day of each month", () => {
    expect(monthBounds("2024-02")).toEqual({ start: "2024-02-01", end: "2024-02-29" })
    expect(monthBounds("2026-02")).toEqual({ start: "2026-02-01", end: "2026-02-28" })
    expect(monthBounds("2026-04").end).toBe("2026-04-30")
    expect(monthBounds("2026-12").end).toBe("2026-12-31")
  })

  it("formats labels in Portuguese", () => {
    const today = "2026-12-12"
    expect(formatDayLabel("2026-12-12", today)).toBe("Hoje")
    expect(formatDayLabel("2026-12-11", today)).toBe("Ontem")
    expect(formatDayLabel("2026-12-13", today)).toBe("Amanhã")
    expect(formatDayLabel("2026-12-08", today)).toBe("Terça-feira, 8 de dezembro")
    expect(formatDayLabel("2025-12-08", today)).toBe("Segunda-feira, 8 de dezembro de 2025")
    expect(formatMonthLabel("2026-03")).toBe("março de 2026")
    expect(formatShortDate("2026-03-05")).toBe("05/03/2026")
  })
})
