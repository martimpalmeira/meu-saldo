import { describe, expect, it } from "vitest"
import {
  describeSchedule,
  monthlyEquivalent,
  nextOnOrAfter,
  occurrenceAt,
  occurrencesBetween,
  type Schedule,
} from "@/lib/recurrence"

const monthly31: Schedule = {
  frequency: "monthly",
  interval: 1,
  startDate: "2027-01-31",
  endDate: null,
}

describe("recurrence calendar (spec 6.4)", () => {
  it("acceptance: rent on the 31st works in February and comes back to 31", () => {
    expect(occurrencesBetween(monthly31, "2027-01-01", "2027-05-31")).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
      "2027-05-31",
    ])
    expect(occurrenceAt(monthly31, 13)).toBe("2028-02-29") // leap year
  })

  it("handles weekly, every N and yearly (29/02)", () => {
    const biweekly: Schedule = {
      frequency: "weekly",
      interval: 2,
      startDate: "2026-12-04",
      endDate: null,
    }
    expect(occurrencesBetween(biweekly, "2026-12-01", "2027-01-15")).toEqual([
      "2026-12-04",
      "2026-12-18",
      "2027-01-01",
      "2027-01-15",
    ])
    const leap: Schedule = {
      frequency: "yearly",
      interval: 1,
      startDate: "2028-02-29",
      endDate: null,
    }
    expect([1, 2, 3, 4].map((n) => occurrenceAt(leap, n))).toEqual([
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ])
    const quarterly: Schedule = {
      frequency: "monthly",
      interval: 3,
      startDate: "2026-11-30",
      endDate: null,
    }
    expect(occurrencesBetween(quarterly, "2026-11-01", "2027-06-30")).toEqual([
      "2026-11-30",
      "2027-02-28",
      "2027-05-30",
    ])
  })

  it("finds the next occurrence and respects the end date", () => {
    expect(nextOnOrAfter(monthly31, "2027-02-01")).toBe("2027-02-28")
    expect(nextOnOrAfter(monthly31, "2027-02-28")).toBe("2027-02-28")
    expect(nextOnOrAfter(monthly31, "2026-06-01")).toBe("2027-01-31")
    expect(nextOnOrAfter(monthly31, "2035-07-01")).toBe("2035-07-31")
    const ending = { ...monthly31, endDate: "2027-03-30" }
    expect(nextOnOrAfter(ending, "2027-03-01")).toBeNull()
    expect(occurrencesBetween(ending, "2027-01-01", "2027-12-31")).toEqual([
      "2027-01-31",
      "2027-02-28",
    ])
  })

  it("describes the schedule in Portuguese", () => {
    expect(describeSchedule(monthly31)).toBe("Todo mês, dia 31")
    expect(describeSchedule({ ...monthly31, interval: 2 })).toBe("A cada 2 meses, dia 31")
    expect(describeSchedule({ frequency: "weekly", interval: 1, startDate: "2026-12-11" })).toBe(
      "Toda semana, às sextas-feiras",
    )
    expect(describeSchedule({ frequency: "weekly", interval: 2, startDate: "2026-12-12" })).toBe(
      "A cada 2 semanas, aos sábados",
    )
    expect(describeSchedule({ frequency: "yearly", interval: 1, startDate: "2027-03-05" })).toBe(
      "Todo ano, em 5 de março",
    )
  })

  it("converts to a monthly average", () => {
    expect(monthlyEquivalent(150000n, "monthly", 1)).toBe(150000n)
    expect(monthlyEquivalent(30000n, "monthly", 3)).toBe(10000n)
    expect(monthlyEquivalent(120000n, "yearly", 1)).toBe(10000n)
    expect(monthlyEquivalent(10000n, "weekly", 1)).toBe(43333n) // 100 × 52 / 12
    expect(monthlyEquivalent(1n, "monthly", 2)).toBe(1n) // rounds half up
  })
})
