/**
 * Addresses of the JavaScript files a page's HTML needs: its <script> tags and the chunks listed
 * in the inline data that React uses to load the rest.
 */
export function offlineScripts(html: string): string[] {
  const found = html.matchAll(/(?:\/_next\/)?static\/[\w\-./~%[\]()]+?\.js(?:\?dpl=[\w-]+)?/g)
  return [...new Set([...found].map(([m]) => (m.startsWith("/_next/") ? m : `/_next/${m}`)))]
}
