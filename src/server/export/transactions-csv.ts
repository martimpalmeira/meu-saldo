import "server-only"

import { brDate, brNumber, type CsvCell, toCsv } from "@/lib/export/csv"
import { listTransactionsForExport, type TransactionListItem } from "@/server/data/transactions"

const TYPE_LABEL = { expense: "Despesa", income: "Receita", transfer: "Transferência" } as const

export const TRANSACTION_CSV_HEADER = [
  "Data",
  "Data no relatório",
  "Descrição",
  "Tipo",
  "Categoria",
  "Subcategoria",
  "Conta ou cartão",
  "Destino",
  "Valor (R$)",
  "Situação",
  "Parcela",
  "Etiquetas",
  "Observações",
]

/** One CSV row; expenses are negative, income positive, transfers positive (they are neither). */
export function transactionCsvRow(t: TransactionListItem): CsvCell[] {
  const isCardPayment = t.type === "transfer" && !!t.counterpartCardName
  const signed = t.type === "expense" ? -t.amountCents : t.amountCents
  return [
    brDate(t.date),
    brDate(t.reportDate),
    t.description,
    isCardPayment ? "Pagamento de fatura" : TYPE_LABEL[t.type],
    t.parentCategoryName ?? t.categoryName,
    t.parentCategoryName ? t.categoryName : null,
    t.accountName ?? t.creditCardName,
    t.type === "transfer" ? (t.counterpartAccountName ?? t.counterpartCardName) : null,
    brNumber(signed),
    t.status === "pending" ? "Pendente" : t.type === "income" ? "Recebido" : "Pago",
    t.installmentTotal ? `${t.installmentNumber}/${t.installmentTotal}` : null,
    t.tags.join(", ") || null,
    t.notes,
  ]
}

export function transactionsToCsv(rows: TransactionListItem[]) {
  return toCsv(TRANSACTION_CSV_HEADER, rows.map(transactionCsvRow))
}

/** CSV of the period's transactions (by report date, like the report itself). */
export async function buildTransactionsCsv(userId: string, range: { from: string; to: string }) {
  return transactionsToCsv(await listTransactionsForExport(userId, range))
}
