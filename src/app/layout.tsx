import type { Metadata, Viewport } from "next"
import { Plus_Jakarta_Sans } from "next/font/google"
import { headers } from "next/headers"
import { Providers } from "@/components/providers"
import { splashStartupImages } from "@/lib/pwa/splash"
import "./globals.css"

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  // pt-BR fits in "latin" (incl. − › €): one preloaded file keeps the LCP low (spec 9).
  subsets: ["latin"],
  display: "swap",
})

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Meu Saldo: suas finanças sem complicação",
    template: "%s · Meu Saldo",
  },
  description:
    "Registre gastos em segundos, planeje o mês com orçamentos, controle cartões e alcance suas metas.",
  applicationName: "Meu Saldo",
  appleWebApp: {
    capable: true,
    title: "Meu Saldo",
    statusBarStyle: "default",
    startupImage: splashStartupImages(),
  },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F8F6" },
    { media: "(prefers-color-scheme: dark)", color: "#0E1412" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Set by src/proxy.ts. Reading headers renders every page per request, which the CSP nonce needs.
  const nonce = (await headers()).get("x-nonce") ?? undefined

  return (
    <html
      lang="pt-BR"
      className={`${jakarta.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full">
        <Providers nonce={nonce}>{children}</Providers>
      </body>
    </html>
  )
}
