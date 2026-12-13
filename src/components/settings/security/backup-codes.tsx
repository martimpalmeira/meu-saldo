"use client"

import { Copy, Download, Printer } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

/** Backup codes with copy / download (.txt) / print. Shown only right after generation. */
export function BackupCodes({ codes }: { codes: string[] }) {
  const text = [
    "Meu Saldo: códigos de backup da verificação em duas etapas",
    "Cada código funciona uma única vez. Guarde em local seguro.",
    "",
    ...codes,
  ].join("\n")

  return (
    <div className="space-y-3">
      <ul
        aria-label="Códigos de backup"
        className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/50 p-3 font-mono text-sm tracking-wider"
      >
        {codes.map((code) => (
          <li key={code} className="rounded bg-card px-2 py-1 text-center">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(codes.join("\n"))
            toast.success("Códigos copiados.")
          }}
        >
          <Copy aria-hidden data-icon="inline-start" />
          Copiar
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }))
            const a = document.createElement("a")
            a.href = url
            a.download = "meu-saldo-codigos-de-backup.txt"
            a.click()
            URL.revokeObjectURL(url)
          }}
        >
          <Download aria-hidden data-icon="inline-start" />
          Baixar
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            const w = window.open("", "_blank", "noopener=no,width=480,height=640")
            if (!w) return
            const pre = w.document.createElement("pre")
            pre.textContent = text
            pre.style.font = "16px/1.6 monospace"
            w.document.title = "Códigos de backup"
            w.document.body.appendChild(pre)
            w.print()
          }}
        >
          <Printer aria-hidden data-icon="inline-start" />
          Imprimir
        </Button>
      </div>
    </div>
  )
}
