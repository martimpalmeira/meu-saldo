import type { MetadataRoute } from "next"
import { env } from "@/lib/env"
import { PROTECTED_PREFIXES } from "@/lib/routes"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", ...PROTECTED_PREFIXES] },
    sitemap: `${env.NEXT_PUBLIC_APP_URL}/sitemap.xml`,
  }
}
