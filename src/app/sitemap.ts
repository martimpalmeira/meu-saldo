import type { MetadataRoute } from "next"
import { env } from "@/lib/env"

/** Only the public pages; everything else needs an account. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = env.NEXT_PUBLIC_APP_URL
  return [
    { url: `${base}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/cadastro`, changeFrequency: "yearly", priority: 0.6 },
    { url: `${base}/termos`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacidade`, changeFrequency: "yearly", priority: 0.3 },
  ]
}
