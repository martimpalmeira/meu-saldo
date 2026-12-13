import { headers } from "next/headers"
import { todayInTimeZone } from "@/lib/dates"
import { attachment, userDataZipName } from "@/lib/export/file-names"
import { getPreferences } from "@/server/data/preferences"
import { downloadHeaders, guardExport } from "@/server/export/guard"
import { buildUserDataZip } from "@/server/export/user-data"
import { recordAuditEvent } from "@/server/services/audit"

/** LGPD export (spec 7.12): every piece of the signed-in user's data, JSON + CSV in a ZIP. */
export async function GET() {
  const guard = await guardExport("dataExport")
  if (!guard.ok) return guard.response
  const userId = guard.session.user.id
  const prefs = await getPreferences(userId)
  const today = todayInTimeZone(prefs.timezone)
  const zip = await buildUserDataZip(userId, today)
  await recordAuditEvent({ userId, event: "data_exported", headers: await headers() })
  return new Response(new Uint8Array(zip), {
    headers: downloadHeaders("application/zip", attachment(userDataZipName(today))),
  })
}
