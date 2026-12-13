import { addMonths, type IsoDate, type IsoMonth, monthBounds, monthOf } from "./dates"

/**
 * Credit card invoice calendar (spec 6.3). Pure functions, shared by server and client.
 *
 * - A purchase made BEFORE the closing day of its month goes into the invoice that closes in
 *   that month; ON the closing day or after, into the next one.
 * - Days that do not exist in a month (31 in February) mean the last day of that month.
 * - The invoice is named by the month of its due date (decision of 2026-12-13): a card that
 *   closes on the 25th and is due on the 5th puts a purchase of 10/03 in the "April invoice".
 */

export type CardCalendar = { closingDay: number; dueDay: number }

export type InvoicePeriod = {
  /** Month of the due date (YYYY-MM): the invoice's name. */
  referenceMonth: IsoMonth
  closingDate: IsoDate
  dueDate: IsoDate
}

/** The given day in the month, clamped to the month's last day. */
export function dayInMonth(month: IsoMonth, day: number): IsoDate {
  const last = Number(monthBounds(month).end.slice(8))
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`
}

/** Due after closing in the same month (closes 3, due 10) or in the next one (closes 25, due 5). */
function dueMonthOffset(card: CardCalendar) {
  return card.dueDay > card.closingDay ? 0 : 1
}

/** Invoice that closes in `closingMonth`. */
export function invoiceClosingIn(card: CardCalendar, closingMonth: IsoMonth): InvoicePeriod {
  const dueMonth = addMonths(closingMonth, dueMonthOffset(card))
  return {
    referenceMonth: dueMonth,
    closingDate: dayInMonth(closingMonth, card.closingDay),
    dueDate: dayInMonth(dueMonth, card.dueDay),
  }
}

/** Invoice named `referenceMonth` (the month it is due). */
export function invoiceForMonth(card: CardCalendar, referenceMonth: IsoMonth): InvoicePeriod {
  return invoiceClosingIn(card, addMonths(referenceMonth, -dueMonthOffset(card)))
}

/** Invoice of a purchase made on `date`; `offset` moves to later invoices (installments). */
export function invoiceForPurchase(card: CardCalendar, date: IsoDate, offset = 0): InvoicePeriod {
  const month = monthOf(date)
  const closingMonth = date < dayInMonth(month, card.closingDay) ? month : addMonths(month, 1)
  return invoiceClosingIn(card, addMonths(closingMonth, offset))
}

/** Date of installment `index` (0 = first): same day, one month later each, clamped. */
export function installmentDate(date: IsoDate, index: number): IsoDate {
  return dayInMonth(addMonths(monthOf(date), index), Number(date.slice(8)))
}

export type InvoiceStatus = "open" | "closed" | "paid"

/**
 * Status shown to the user. Paid when the payments cover a positive total; otherwise closed
 * from the closing date on (the daily cron also stores it), open before that.
 */
export function invoiceStatus(
  invoice: { closingDate: IsoDate; totalCents: bigint; paidCents: bigint },
  today: IsoDate,
): InvoiceStatus {
  if (invoice.totalCents > 0n && invoice.paidCents >= invoice.totalCents) return "paid"
  return today >= invoice.closingDate ? "closed" : "open"
}

/** "Fatura de abril de 2027". */
export function invoiceLabel(referenceMonth: IsoMonth) {
  const [year, month] = referenceMonth.split("-").map(Number)
  const name = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(year!, month! - 1, 1)),
  )
  return `Fatura de ${name} de ${year}`
}
